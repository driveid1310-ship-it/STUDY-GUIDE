import { Router } from 'express';
import type { AppConfig } from '../config.js';
import { decryptSecretWithFallback } from '../crypto.js';
import type { OcryxRepository } from '../db/repository.js';
import { logger } from '../logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import type { UsageLimiter } from '../middleware/rateLimit.js';
import { createSolveRequestSchema, normalizeImageData } from '../middleware/validate.js';
import { MODE_SYSTEM_PROMPTS, buildUserPrompt, extractDetectedType } from '../prompts.js';
import type { ProviderRegistry } from '../providers/index.js';
import type { ProviderId, SolveResponse } from '../types.js';

export function createSolveRouter(
  config: AppConfig,
  registry: ProviderRegistry,
  limiter: UsageLimiter,
  db?: OcryxRepository
): Router {
  const router = Router();
  const schema = createSolveRequestSchema(config.maxQuestionChars, config.maxImageBytes);

  router.post('/solve', async (req, res, next) => {
    try {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
            details: parsed.error.issues.map((i) => ({
              field: i.path.join('.'),
              message: i.message,
            })),
          },
        });
        return;
      }

      const payload = normalizeImageData(parsed.data);
      const authReq = req as AuthenticatedRequest;
      const clientKey = limiter.getClientKey(req);

      // Determine provider: explicit request -> synced account default -> server default
      const providerId: ProviderId =
        payload.provider ?? authReq.user?.defaultProvider ?? config.defaultProvider;
      const adapter = registry[providerId];
      if (!adapter) {
        res.status(400).json({
          error: {
            code: 'UNSUPPORTED_PROVIDER',
            message: `Unsupported AI provider: ${providerId}`,
          },
        });
        return;
      }

      if (payload.image && !adapter.supportsImages) {
        res.status(400).json({
          error: {
            code: 'IMAGE_UNSUPPORTED',
            message: `Provider "${adapter.label}" does not support image questions.`,
          },
        });
        return;
      }

      // Key resolution order:
      // 1) Ephemeral X-Provider-Api-Key header (when ALLOW_BYOK=true)
      // 2) Authenticated user's AES-256-GCM encrypted stored key (decrypted strictly in memory)
      // 3) Server-configured provider key
      const byokHeader = req.headers['x-provider-api-key'];
      const headerByokKey =
        config.allowByok && typeof byokHeader === 'string' && byokHeader.trim().length >= 8
          ? byokHeader.trim()
          : '';

      let accountStoredKey = '';
      if (!headerByokKey && authReq.user && db) {
        const stored = await db.getUserApiKey(authReq.user.id, providerId);
        if (stored) {
          try {
            const decrypted = decryptSecretWithFallback(
              stored.encrypted,
              config.encryptionMasterKey,
              config.previousEncryptionKeys
            );
            accountStoredKey = decrypted.plaintext;
          } catch {
            res.status(500).json({
              error: {
                code: 'DECRYPTION_FAILED',
                message: `Could not decrypt your saved ${adapter.label} key. Please re-save it in API Settings.`,
                provider: providerId,
              },
            });
            return;
          }
        }
      }

      const serverKey = config.providers[providerId].apiKey;
      const apiKey = headerByokKey || accountStoredKey || serverKey;
      const accessMode = headerByokKey || accountStoredKey ? 'byok' : 'owner-funded';

      if (!apiKey) {
        res.status(503).json({
          error: {
            code: 'PROVIDER_NOT_CONFIGURED',
            message: authReq.user
              ? `No API key is connected for ${adapter.label}. Add your key in API Settings (/settings) or switch to a connected provider.`
              : config.allowByok
                ? `No server API key is configured for ${adapter.label}. Sign in with Google to save your encrypted key in API Settings, or provide one via header.`
                : `No server API key is configured for ${adapter.label}.`,
            provider: providerId,
          },
        });
        return;
      }

      // Enforce non-content rate limits & daily quota
      const limitResult = limiter.checkAndConsume(clientKey);
      if (!limitResult.allowed) {
        if (limitResult.retryAfterSec) {
          res.setHeader('Retry-After', String(limitResult.retryAfterSec));
        }
        res.status(429).json({
          error: {
            code: limitResult.reason === 'DAILY_QUOTA' ? 'DAILY_QUOTA_EXCEEDED' : 'RATE_LIMIT_EXCEEDED',
            message:
              limitResult.reason === 'DAILY_QUOTA'
                ? 'Daily request quota reached. Please try again tomorrow.'
                : `Too many requests. Please wait ${limitResult.retryAfterSec ?? 1} seconds and try again.`,
          },
          quota: limitResult.quota,
        });
        return;
      }

      const model = payload.model ?? config.providers[providerId].defaultModel;
      const systemPrompt = MODE_SYSTEM_PROMPTS[payload.mode];
      const userPrompt = buildUserPrompt(payload.question, Boolean(payload.image), payload.mode);

      const clientAbortController = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) {
          clientAbortController.abort();
        }
      };
      res.on('close', onClose);

      const startedAt = Date.now();
      let result;
      try {
        result = await adapter.generate({
          systemPrompt,
          userPrompt,
          image: payload.image,
          model,
          apiKey,
          maxOutputTokens: config.aiMaxOutputTokens,
          timeoutMs: config.aiRequestTimeoutMs,
          signal: clientAbortController.signal,
        });
      } finally {
        res.off('close', onClose);
      }

      if (res.writableEnded || clientAbortController.signal.aborted) {
        return;
      }

      const latencyMs = Date.now() - startedAt;

      // Privacy guarantee: log ONLY non-content metadata.
      logger.info('solve_completed', {
        clientHash: clientKey,
        mode: payload.mode,
        provider: result.provider,
        model: result.model,
        accessMode,
        hasImage: Boolean(payload.image),
        questionLength: payload.question.length,
        latencyMs,
        inputTokens: result.usage?.inputTokens,
        outputTokens: result.usage?.outputTokens,
      });

      const responseBody: SolveResponse = {
        answer: result.answer,
        mode: payload.mode,
        detectedType: extractDetectedType(result.answer, payload.mode),
        provider: result.provider,
        model: result.model,
        accessMode,
        usage: result.usage,
        quota: limitResult.quota,
      };

      res.json(responseBody);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
