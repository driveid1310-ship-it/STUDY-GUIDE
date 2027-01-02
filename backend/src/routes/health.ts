import { Router } from 'express';
import type { AppConfig } from '../config.js';
import type { OcryxRepository } from '../db/repository.js';
import { type ProviderRegistry, getProviderStatuses } from '../providers/index.js';

export function createHealthRouter(
  config: AppConfig,
  registry: ProviderRegistry,
  repo?: OcryxRepository
): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const providers = getProviderStatuses(registry, config);
    const anyConfigured = providers.some((p) => p.configured);
    const dbCheck = repo?.healthCheck ? await repo.healthCheck() : { ok: true, dialect: repo?.dialect ?? 'sqlite' };
    res.status(dbCheck.ok ? 200 : 503).json({
      status: dbCheck.ok ? 'ok' : 'degraded',
      service: 'ocryx-api',
      version: '1.0.0',
      database: dbCheck.dialect,
      databaseOk: dbCheck.ok,
      defaultProvider: config.defaultProvider,
      aiConfigured: anyConfigured,
      allowByok: config.allowByok,
      historyStored: false,
      providers,
    });
  });

  router.get('/providers', (_req, res) => {
    res.json({
      defaultProvider: config.defaultProvider,
      allowByok: config.allowByok,
      providers: getProviderStatuses(registry, config),
    });
  });

  return router;
}
