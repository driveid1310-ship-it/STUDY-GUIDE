import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { logger } from './logger.js';

let startupStage: 'config' | 'app_init' | 'db_init' | 'listen' = 'config';

async function bootstrap(): Promise<void> {
  startupStage = 'config';
  const config = loadConfig();

  startupStage = 'app_init';
  const { app, limiter, repo } = createApp({ config });

  // Run idempotent, non-destructive schema migrations before accepting traffic.
  startupStage = 'db_init';
  if (repo.init) {
    await repo.init();
  }

  startupStage = 'listen';

  // Periodically prune expired in-memory rate-limit buckets and expired DB sessions
  const pruneTimer = setInterval(() => {
    limiter.prune();
    repo.pruneExpiredSessions().catch(() => {
      logger.warn('session_prune_failed');
    });
  }, 5 * 60 * 1000);
  pruneTimer.unref();

  const server = app.listen(config.port, () => {
    logger.info('server_started', {
      port: config.port,
      nodeEnv: config.nodeEnv,
      database: repo.dialect ?? 'sqlite',
      defaultProvider: config.defaultProvider,
      allowByok: config.allowByok,
      historyStored: false,
    });
  });

  let shuttingDown = false;

  function shutdown(signal: string): void {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('server_shutting_down', { signal });

    const forceTimer = setTimeout(() => {
      logger.warn('server_shutdown_timeout', { signal });
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    clearInterval(pruneTimer);
    server.close(async () => {
      clearTimeout(forceTimer);
      try {
        await repo.close?.();
      } catch {
        // ignore close error during shutdown
      }
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  // Never log raw connection strings or secret values during startup failure.
  const errMsg = err instanceof Error ? err.message : '';
  const pgCode =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : undefined;
  const reason = errMsg.includes('ENCRYPTION_MASTER_KEY')
    ? 'invalid_encryption_key'
    : errMsg.includes('ENOENT')
      ? 'missing_file'
      : undefined;
  logger.error('server_startup_failed', {
    stage: startupStage,
    errorType: err instanceof Error ? err.name : 'StartupError',
    ...(pgCode ? { pgCode } : {}),
    ...(reason ? { reason } : {}),
  });
  process.exit(1);
});
