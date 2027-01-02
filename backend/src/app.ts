import express from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config.js';
import type { OcryxDatabase } from './db.js';
import { createRepository } from './db/factory.js';
import type { OcryxRepository } from './db/repository.js';
import { SqliteOcryxRepository } from './db/sqlite.js';
import { createOptionalAuth } from './middleware/auth.js';
import { createCorsMiddleware } from './middleware/cors.js';
import { createCsrfOriginGuard } from './middleware/csrf.js';
import { errorHandler } from './middleware/errorHandler.js';
import { UsageLimiter } from './middleware/rateLimit.js';
import { type ProviderRegistry, createProviderRegistry } from './providers/index.js';
import { type GoogleTokenVerifier, createAuthRouter } from './routes/auth.js';
import { createHealthRouter } from './routes/health.js';
import { createSettingsRouter } from './routes/settings.js';
import { createSolveRouter } from './routes/solve.js';
import { createUsageRouter } from './routes/usage.js';

export interface CreateAppOptions {
  config: AppConfig;
  registry?: ProviderRegistry;
  limiter?: UsageLimiter;
  /** Legacy synchronous SQLite store (still supported for local tests). */
  db?: OcryxDatabase;
  /** Unified async repository (`PostgresOcryxRepository` or `SqliteOcryxRepository`). */
  repo?: OcryxRepository;
  googleVerifier?: GoogleTokenVerifier;
}

export function createApp(options: CreateAppOptions) {
  const { config } = options;
  const registry = options.registry ?? createProviderRegistry();
  const repo: OcryxRepository =
    options.repo ?? (options.db ? new SqliteOcryxRepository(options.db) : createRepository(config));
  const limiter =
    options.limiter ??
    new UsageLimiter(
      config.rateLimitWindowMs,
      config.rateLimitMaxRequests,
      config.dailyRequestQuota
    );

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(createCorsMiddleware(config.corsOrigins, config.nodeEnv));

  // Sized to fit base64-encoded image payloads up to MAX_IMAGE_BYTES with margin
  const maxBodyBytes = Math.ceil(config.maxImageBytes * 1.4) + 256 * 1024;
  app.use(express.json({ limit: maxBodyBytes }));

  // Ensure API responses are never cached by browsers or intermediaries
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Attach authenticated user context if a valid session cookie or Bearer token is present
  app.use('/api', createOptionalAuth(repo));
  // Defense-in-depth CSRF Origin/Referer verification on cookie-authenticated mutations
  app.use('/api', createCsrfOriginGuard(config.corsOrigins, config.nodeEnv));

  app.use('/api', createHealthRouter(config, registry, repo));
  app.use('/api', createAuthRouter(config, repo, options.googleVerifier));
  app.use('/api', createSettingsRouter(config, repo, registry));
  app.use('/api', createUsageRouter(limiter));
  app.use('/api', createSolveRouter(config, registry, limiter, repo));

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found.',
      },
    });
  });

  app.use(errorHandler);

  return { app, limiter, registry, repo, db: options.db };
}
