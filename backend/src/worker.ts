import { D1OcryxRepository } from './db/d1.js';
import { type WorkerEnv, handleWorkerRequest } from './workers/handler.js';

/**
 * Cloudflare Workers entry point for the OCRYX API.
 * Zero `node:*` imports. Uses Cloudflare D1 (`env.DB`) and Web Crypto API.
 *
 * Scheduled trigger prunes expired sessions from D1 without running a background timer.
 */
export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const repo = new D1OcryxRepository(env.DB);
    return handleWorkerRequest(request, { env, repo });
  },

  async scheduled(_event: unknown, env: WorkerEnv, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<void> {
    const repo = new D1OcryxRepository(env.DB);
    ctx.waitUntil(repo.pruneExpiredSessions());
  },
};
