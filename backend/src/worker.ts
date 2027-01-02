import { D1OcryxRepository } from './db/d1.js';
import { type WorkerEnv, handleWorkerRequest } from './workers/handler.js';
import { WorkerUsageLimiter } from './workers/rateLimit.js';

let isolateLimiter: WorkerUsageLimiter | null = null;
let isolateLimiterKey = '';

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

function getIsolateLimiter(env: WorkerEnv): WorkerUsageLimiter {
  const windowMs = parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60000, 1000, 3600000);
  const maxPerWindow = parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 20, 1, 1000);
  const dailyQuota = parsePositiveInt(env.DAILY_REQUEST_QUOTA, 200, 1, 100000);
  const key = `${windowMs}:${maxPerWindow}:${dailyQuota}`;

  if (!isolateLimiter || isolateLimiterKey !== key) {
    isolateLimiter = new WorkerUsageLimiter(windowMs, maxPerWindow, dailyQuota);
    isolateLimiterKey = key;
  }
  return isolateLimiter;
}

function misconfiguredResponse(message: string): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: 'SERVICE_MISCONFIGURED',
        message,
      },
    }),
    {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        Pragma: 'no-cache',
      },
    }
  );
}

/**
 * Cloudflare Workers entry point for the OCRYX API.
 * Zero `node:*` imports. Uses Cloudflare D1 (`env.DB`), Web Crypto API, and
 * a warm-isolate `WorkerUsageLimiter` (free tier — no KV or Durable Objects).
 *
 * Scheduled trigger prunes expired sessions from D1 and stale isolate limiter buckets.
 */
export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (!env || !env.DB || typeof env.DB.prepare !== 'function') {
      return misconfiguredResponse('Database binding (DB) is not configured on this Worker.');
    }
    const repo = new D1OcryxRepository(env.DB);
    const limiter = getIsolateLimiter(env);
    return handleWorkerRequest(request, { env, repo, limiter });
  },

  async scheduled(
    _event: unknown,
    env: WorkerEnv,
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ): Promise<void> {
    if (isolateLimiter) {
      isolateLimiter.prune();
    }
    if (!env || !env.DB || typeof env.DB.prepare !== 'function') {
      return;
    }
    const repo = new D1OcryxRepository(env.DB);
    ctx.waitUntil(repo.pruneExpiredSessions());
  },
};
