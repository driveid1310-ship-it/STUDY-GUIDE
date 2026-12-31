import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { logger } from './logger.js';

const config = loadConfig();
const { app, limiter, db } = createApp({ config });

// Periodically prune expired in-memory rate-limit buckets and expired DB sessions
const pruneTimer = setInterval(() => {
  limiter.prune();
  db.pruneExpiredSessions();
}, 5 * 60 * 1000);
pruneTimer.unref();

const server = app.listen(config.port, () => {
  logger.info('server_started', {
    port: config.port,
    nodeEnv: config.nodeEnv,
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

  // Force exit if open keep-alive connections stall shutdown
  const forceTimer = setTimeout(() => {
    logger.warn('server_shutdown_timeout', { signal });
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  clearInterval(pruneTimer);
  server.close(() => {
    clearTimeout(forceTimer);
    try {
      db.close();
    } catch {
      // ignore close error during shutdown
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
