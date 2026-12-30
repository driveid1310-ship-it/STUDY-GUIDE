import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { logger } from './logger.js';

const config = loadConfig();
const { app, limiter } = createApp({ config });

// Periodically prune expired in-memory rate-limit buckets
const pruneTimer = setInterval(() => limiter.prune(), 5 * 60 * 1000);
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

function shutdown(signal: string): void {
  logger.info('server_shutting_down', { signal });
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
