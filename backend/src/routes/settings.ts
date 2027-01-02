import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import { decryptSecretWithFallback, encryptSecret, maskApiKey } from '../crypto.js';
import type { OcryxRepository } from '../db/repository.js';
import { logger } from '../logger.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import type { ProviderRegistry } from '../providers/index.js';
import { ProviderError } from '../providers/types.js';
import type { ProviderId } from '../types.js';

const PROVIDER_META: Record<
  ProviderId,
  { docsUrl: string; instructions: string }
> = {
  gemini: {
    docsUrl: 'https://aistudio.google.com/app/apikey',
    instructions: 'Open Google AI Studio, click Create API key, copy the key, and paste it below.',
  },
  openai: {
    docsUrl: 'https://platform.openai.com/api-keys',
    instructions: 'Open OpenAI API Keys, create a new secret key, copy it once, and paste it below.',
  },
  anthropic: {
    docsUrl: 'https://console.anthropic.com/settings/keys',
    instructions: 'Open Anthropic Console Keys, click Create Key, copy it, and paste it below.',
  },
};

const providerParamSchema = z.enum(['gemini', 'openai', 'anthropic']);

const saveKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(12, 'API key appears too short.')
    .max(256, 'API key exceeds maximum allowed length.')
    .refine((v) => !/\s/.test(v), 'API key must not contain spaces.'),
});

const preferencesSchema = z.object({
  defaultProvider: z.enum(['gemini', 'openai', 'anthropic']),
  expectedVersion: z.number().int().min(1).optional(),
});

export function createSettingsRouter(
  config: AppConfig,
  db: OcryxRepository,
  registry: ProviderRegistry
): Router {
  const router = Router();

  // All settings and credential endpoints strictly require authentication
  router.use('/settings', requireAuth);

  /**
   * Returns synced provider preferences & connection metadata.
   * NEVER returns raw or decrypted API keys.
   */
  router.get('/settings', async (req, res) => {
    const user = (req as AuthenticatedRequest).user!;
    const savedKeys = await db.listUserApiKeys(user.id);
    const keyMap = new Map(savedKeys.map((k) => [k.provider, k]));

    const providers = (['gemini', 'openai', 'anthropic'] as ProviderId[]).map((id) => {
      const adapter = registry[id];
      const saved = keyMap.get(id);
      return {
        id,
        label: adapter.label,
        defaultModel: config.providers[id].defaultModel,
        supportsImages: adapter.supportsImages,
        connected: Boolean(saved),
        keyHint: saved?.keyHint ?? null,
        status: saved?.status ?? 'disconnected',
        lastTestedAt: saved?.lastTestedAt ?? null,
        updatedAt: saved?.updatedAt ?? null,
        serverFallbackAvailable: Boolean(config.providers[id].apiKey),
        docsUrl: PROVIDER_META[id].docsUrl,
        instructions: PROVIDER_META[id].instructions,
      };
    });

    res.json({
      defaultProvider: user.defaultProvider,
      settingsVersion: user.settingsVersion,
      providers,
    });
  });

  /**
   * Encrypts and stores (or rotates) a user's API key for the given provider.
   * Never logs or echoes the plaintext key.
   */
  router.put('/settings/keys/:provider', async (req, res) => {
    const user = (req as AuthenticatedRequest).user!;
    const providerParsed = providerParamSchema.safeParse(req.params.provider);
    if (!providerParsed.success) {
      res.status(400).json({
        error: { code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported AI provider.' },
      });
      return;
    }

    const bodyParsed = saveKeySchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: bodyParsed.error.issues[0]?.message ?? 'Invalid API key payload.',
        },
      });
      return;
    }

    const provider = providerParsed.data;
    const encrypted = encryptSecret(bodyParsed.data.apiKey, config.encryptionMasterKey);
    const keyHint = maskApiKey(bodyParsed.data.apiKey);

    const { meta, settingsVersion } = await db.upsertUserApiKey(
      user.id,
      provider,
      encrypted,
      keyHint,
      'connected'
    );

    logger.info('user_api_key_saved', { userId: user.id, provider, keyHint });

    res.json({
      ok: true,
      provider: meta.provider,
      connected: true,
      keyHint: meta.keyHint,
      status: meta.status,
      updatedAt: meta.updatedAt,
      settingsVersion,
    });
  });

  router.delete('/settings/keys/:provider', async (req, res) => {
    const user = (req as AuthenticatedRequest).user!;
    const providerParsed = providerParamSchema.safeParse(req.params.provider);
    if (!providerParsed.success) {
      res.status(400).json({
        error: { code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported AI provider.' },
      });
      return;
    }

    const provider = providerParsed.data;
    const { deleted, settingsVersion } = await db.deleteUserApiKey(user.id, provider);
    logger.info('user_api_key_removed', { userId: user.id, provider, deleted });

    res.json({
      ok: true,
      provider,
      connected: false,
      deleted,
      settingsVersion,
    });
  });

  /**
   * Decrypts the user's stored key strictly in memory and performs a minimal live connectivity test.
   */
  router.post('/settings/keys/:provider/test', async (req, res) => {
    const user = (req as AuthenticatedRequest).user!;
    const providerParsed = providerParamSchema.safeParse(req.params.provider);
    if (!providerParsed.success) {
      res.status(400).json({
        error: { code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported AI provider.' },
      });
      return;
    }

    const provider = providerParsed.data;
    const saved = await db.getUserApiKey(user.id, provider);
    if (!saved) {
      res.status(404).json({
        error: {
          code: 'KEY_NOT_FOUND',
          message: `No API key is saved for ${provider}. Add a key first.`,
        },
      });
      return;
    }

    let plainKey: string;
    try {
      const decrypted = decryptSecretWithFallback(
        saved.encrypted,
        config.encryptionMasterKey,
        config.previousEncryptionKeys
      );
      plainKey = decrypted.plaintext;
    } catch {
      res.status(500).json({
        error: {
          code: 'DECRYPTION_FAILED',
          message: 'Could not decrypt stored credential. Re-enter the API key to rotate it.',
        },
      });
      return;
    }

    const adapter = registry[provider];
    const startedAt = Date.now();
    try {
      await adapter.generate({
        systemPrompt: 'Respond with exactly the single word OK.',
        userPrompt: 'Connection check. Reply OK.',
        model: config.providers[provider].defaultModel,
        apiKey: plainKey,
        maxOutputTokens: 16,
        timeoutMs: Math.min(config.aiRequestTimeoutMs, 15000),
      });

      const latencyMs = Date.now() - startedAt;
      const updated = await db.updateUserApiKeyStatus(user.id, provider, 'connected');
      logger.info('user_api_key_tested', { userId: user.id, provider, status: 'connected', latencyMs });

      res.json({
        ok: true,
        provider,
        status: 'connected',
        message: `${adapter.label} connection verified.`,
        latencyMs,
        lastTestedAt: updated?.lastTestedAt ?? new Date().toISOString(),
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const isAuthErr = err instanceof ProviderError && err.statusCode === 401;
      const nextStatus = isAuthErr ? 'invalid' : saved.status;
      const updated = await db.updateUserApiKeyStatus(user.id, provider, nextStatus);
      const message =
        err instanceof ProviderError
          ? err.message
          : `Failed to verify ${adapter.label} connection.`;

      logger.warn('user_api_key_test_failed', {
        userId: user.id,
        provider,
        status: nextStatus,
        code: err instanceof ProviderError ? err.code : 'TEST_ERROR',
      });

      res.status(isAuthErr ? 400 : 502).json({
        ok: false,
        provider,
        status: nextStatus,
        message,
        latencyMs,
        lastTestedAt: updated?.lastTestedAt ?? new Date().toISOString(),
      });
    }
  });

  /**
   * Updates synced user preferences (defaultProvider) with optimistic concurrency control.
   */
  router.patch('/settings/preferences', async (req, res) => {
    const user = (req as AuthenticatedRequest).user!;
    const parsed = preferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid preferences payload.',
        },
      });
      return;
    }

    const result = await db.updateDefaultProvider(
      user.id,
      parsed.data.defaultProvider,
      parsed.data.expectedVersion
    );

    if (!result.ok) {
      res.status(409).json({
        error: {
          code: 'VERSION_CONFLICT',
          message: 'Settings were updated on another device. Reloading latest state.',
        },
        defaultProvider: result.user?.defaultProvider ?? user.defaultProvider,
        settingsVersion: result.user?.settingsVersion ?? user.settingsVersion,
      });
      return;
    }

    logger.info('user_preferences_updated', {
      userId: user.id,
      defaultProvider: result.user.defaultProvider,
      settingsVersion: result.user.settingsVersion,
    });

    res.json({
      ok: true,
      defaultProvider: result.user.defaultProvider,
      settingsVersion: result.user.settingsVersion,
    });
  });

  return router;
}
