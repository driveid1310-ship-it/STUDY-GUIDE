import { Router } from 'express';
import type { UsageLimiter } from '../middleware/rateLimit.js';

export function createUsageRouter(limiter: UsageLimiter): Router {
  const router = Router();

  router.get('/usage', (req, res) => {
    const clientKey = limiter.getClientKey(req);
    const quota = limiter.getQuota(clientKey);
    res.json({
      quota,
      historyStored: false,
      note: 'Only anonymous daily request counters are kept in memory for rate limiting.',
    });
  });

  return router;
}
