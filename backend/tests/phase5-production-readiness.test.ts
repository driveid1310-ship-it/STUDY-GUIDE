import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

describe('OCRYX Phase 5 — Production Readiness & Deployment Contract', () => {
  it('render.yaml configures Free plan with external DATABASE_URL, health check, and non-hardcoded secrets', () => {
    const renderYaml = fs.readFileSync(path.join(repoRoot, 'render.yaml'), 'utf8');
    expect(renderYaml).toContain('plan: free');
    expect(renderYaml).not.toContain('mountPath: /var/data');
    expect(renderYaml).toContain('healthCheckPath: /api/health');
    expect(renderYaml).toContain('key: DATABASE_URL');
    expect(renderYaml).toContain('value: production');
    for (const secretKey of [
      'DATABASE_URL',
      'ENCRYPTION_MASTER_KEY',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'GEMINI_API_KEY',
      'OPENAI_API_KEY',
      'ANTHROPIC_API_KEY',
    ]) {
      const idx = renderYaml.indexOf(`key: ${secretKey}`);
      expect(idx).toBeGreaterThan(-1);
      const snippet = renderYaml.slice(idx, idx + 80);
      expect(snippet).toContain('sync: false');
    }
  });

  it('website/vercel.json sets SPA rewrite and required security headers', () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(repoRoot, 'website/vercel.json'), 'utf8'));
    const headers = vercel.headers[0].headers as Array<{ key: string; value: string }>;
    const map = new Map(headers.map((h) => [h.key, h.value]));
    expect(map.get('X-Content-Type-Options')).toBe('nosniff');
    expect(map.get('X-Frame-Options')).toBe('DENY');
    expect(map.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(map.get('Permissions-Policy')).toContain('camera=()');
  });

  it('website sample constants no longer carry NEET-only branding labels', () => {
    const constants = fs.readFileSync(path.join(repoRoot, 'website/src/lib/constants.ts'), 'utf8');
    expect(constants).not.toMatch(/\bNEET\b/i);
  });

  it('fails fast in production when ENCRYPTION_MASTER_KEY is missing', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.ENCRYPTION_MASTER_KEY;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ENCRYPTION_MASTER_KEY;
      expect(() => loadConfig()).toThrow(/ENCRYPTION_MASTER_KEY is required in production/);
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevKey === undefined) delete process.env.ENCRYPTION_MASTER_KEY;
      else process.env.ENCRYPTION_MASTER_KEY = prevKey;
    }
  });
});
