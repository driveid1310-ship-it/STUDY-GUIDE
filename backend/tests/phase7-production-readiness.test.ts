import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import workerEntry from '../src/worker.js';
import type { WorkerEnv } from '../src/workers/handler.js';
import { createSqliteD1Shim } from './phase6-d1-and-crypto.test.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

describe('OCRYX Phase 7 — Worker Isolate Readiness & Production Preflight', () => {
  it('returns clean 500 SERVICE_MISCONFIGURED JSON when DB binding is missing', async () => {
    const res = await workerEntry.fetch(
      new Request('https://ocryx-api.example.workers.dev/api/health'),
      {} as WorkerEnv
    );
    expect(res.status).toBe(500);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('SERVICE_MISCONFIGURED');
  });

  it('persists isolate-scoped rate-limit state across sequential Worker invocations', async () => {
    const { d1, sqlite } = createSqliteD1Shim();
    const env: WorkerEnv = {
      DB: d1,
      NODE_ENV: 'production',
      ENCRYPTION_MASTER_KEY: crypto.randomBytes(32).toString('hex'),
      FRONTEND_URL: 'https://ocryx.pages.dev',
      CORS_ORIGINS: 'https://ocryx.pages.dev',
      DEFAULT_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'mock-server-key-for-limit-test',
      RATE_LIMIT_WINDOW_MS: '60000',
      RATE_LIMIT_MAX_REQUESTS: '2',
      DAILY_REQUEST_QUOTA: '10',
    };

    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'A. OK' }] } }],
          usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    try {
      const makeSolveReq = () =>
        new Request('https://ocryx-api.example.workers.dev/api/solve', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': 'phase7-isolate-test-client',
          },
          body: JSON.stringify({ mode: 'mcq', question: '2+2?', provider: 'gemini' }),
        });

      const r1 = await workerEntry.fetch(makeSolveReq(), env);
      const r2 = await workerEntry.fetch(makeSolveReq(), env);
      const r3 = await workerEntry.fetch(makeSolveReq(), env);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(r3.status).toBe(429);
      const r3Body = (await r3.json()) as { error: { code: string } };
      expect(r3Body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    } finally {
      globalThis.fetch = origFetch;
      sqlite.close();
    }
  });

  it('passes read-only production readiness check with zero FAILs and flags pending provisioning', async () => {
    const scriptPath = path.join(repoRoot, 'backend/scripts/check-production-readiness.mjs');
    const { runProductionReadinessCheck } = await import(scriptPath);
    const report = runProductionReadinessCheck(repoRoot);

    expect(report.ok).toBe(true);
    expect(report.summary.fail).toBe(0);
    expect(report.summary.pending).toBeGreaterThanOrEqual(2);

    const secretCheck = report.checks.find((c: { id: string }) => c.id === 'secret-scan');
    expect(secretCheck?.status).toBe('pass');
  });

  it('keeps Phase 7 documentation and rollback artifacts present', () => {
    for (const rel of [
      'docs/infrastructure/production-deployment.md',
      'docs/infrastructure/cloudflare-setup.md',
      'docs/infrastructure/production-secrets.md',
      'docs/infrastructure/production-checklist.md',
      'docs/infrastructure/production-rollback.md',
    ]) {
      expect(fs.existsSync(path.join(repoRoot, rel)), `Missing ${rel}`).toBe(true);
    }
  });
});
