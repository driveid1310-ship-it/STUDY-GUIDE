import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { OcryxDatabase } from '../src/db.js';
import {
  clearSessionCookie,
  setAccountsCookie,
  setSessionCookie,
} from '../src/middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

function createMockRes() {
  const cookies: string[] = [];
  return {
    cookies,
    append(name: string, value: string) {
      if (name === 'Set-Cookie') cookies.push(value);
      return this;
    },
  };
}

describe('OCRYX Phase 8 — Active Vercel + Render Production Path', () => {
  it('defaults COOKIE_SAME_SITE to Lax and only allows None in production (with Secure)', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.ENCRYPTION_MASTER_KEY;
    const prevSameSite = process.env.COOKIE_SAME_SITE;
    try {
      process.env.ENCRYPTION_MASTER_KEY = 'a'.repeat(64);

      process.env.NODE_ENV = 'production';
      delete process.env.COOKIE_SAME_SITE;
      expect(loadConfig().cookieSameSite).toBe('Lax');

      process.env.COOKIE_SAME_SITE = 'None';
      expect(loadConfig().cookieSameSite).toBe('None');

      // Never allow SameSite=None without Secure in non-production
      process.env.NODE_ENV = 'development';
      process.env.COOKIE_SAME_SITE = 'None';
      expect(loadConfig().cookieSameSite).toBe('Lax');
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevKey === undefined) delete process.env.ENCRYPTION_MASTER_KEY;
      else process.env.ENCRYPTION_MASTER_KEY = prevKey;
      if (prevSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
      else process.env.COOKIE_SAME_SITE = prevSameSite;
    }
  });

  it('applies SameSite=None; Secure; HttpOnly across session, clear, and accounts cookies in production', () => {
    const prodConfig = {
      ...loadConfig(),
      nodeEnv: 'production',
      cookieSameSite: 'None' as const,
      sessionTtlMs: 3600 * 1000,
    };

    const res = createMockRes();
    const token = 'a'.repeat(32);
    setSessionCookie(res as unknown as Parameters<typeof setSessionCookie>[0], token, prodConfig);
    setAccountsCookie(res as unknown as Parameters<typeof setAccountsCookie>[0], [token], prodConfig);
    clearSessionCookie(res as unknown as Parameters<typeof clearSessionCookie>[0], prodConfig);

    expect(res.cookies).toHaveLength(3);
    for (const c of res.cookies) {
      expect(c).toContain('HttpOnly');
      expect(c).toContain('Secure');
      expect(c).toContain('SameSite=None');
      expect(c).toContain('Path=/');
    }
  });

  it('serves /api/health with zero-history guarantee and hardened security headers on Express backend', async () => {
    const db = new OcryxDatabase(':memory:');
    const config = {
      ...loadConfig(),
      nodeEnv: 'production',
      encryptionMasterKey: Buffer.alloc(32, 1),
      corsOrigins: ['https://ocryx.example'],
    };
    const { app } = createApp({ config, db });
    try {
      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'https://ocryx.example');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('ocryx-api');
      expect(res.body.historyStored).toBe(false);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.headers['access-control-allow-origin']).toBe('https://ocryx.example');
    } finally {
      db.close();
    }
  });

  it('keeps both active Vercel + Render configs and optional Cloudflare Phase 6/7 artifacts intact', () => {
    for (const rel of [
      'render.yaml',
      'website/vercel.json',
      'backend/Dockerfile',
      'docs/infrastructure/vercel-render-production.md',
      // Optional future Cloudflare path preserved:
      'backend/src/worker.ts',
      'backend/wrangler.toml',
      'backend/migrations/0001_initial.sql',
      'website/public/_redirects',
      'website/public/_headers',
    ]) {
      expect(fs.existsSync(path.join(repoRoot, rel)), `Missing ${rel}`).toBe(true);
    }

    const renderYaml = fs.readFileSync(path.join(repoRoot, 'render.yaml'), 'utf8');
    expect(renderYaml).toContain('plan: free');
    expect(renderYaml).not.toContain('disk:');
    expect(renderYaml).toContain('key: DATABASE_URL');
    expect(renderYaml).toContain('key: COOKIE_SAME_SITE');
    expect(renderYaml).toContain('healthCheckPath: /api/health');

    const dockerfile = fs.readFileSync(path.join(repoRoot, 'backend/Dockerfile'), 'utf8');
    expect(dockerfile).toContain('OCRYX Backend API');
    expect(dockerfile).not.toMatch(/STUDY GUIDE/i);
  });
});
