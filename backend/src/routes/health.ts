import { Router } from 'express';
import type { AppConfig } from '../config.js';
import { type ProviderRegistry, getProviderStatuses } from '../providers/index.js';

export function createHealthRouter(config: AppConfig, registry: ProviderRegistry): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const providers = getProviderStatuses(registry, config);
    const anyConfigured = providers.some((p) => p.configured);
    res.json({
      status: 'ok',
      service: 'study-guide-api',
      version: '1.0.0',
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
