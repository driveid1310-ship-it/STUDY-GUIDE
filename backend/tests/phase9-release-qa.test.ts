import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

describe('OCRYX Phase 9 — Final Release QA (Privacy, Branding, Permissions, Docs)', () => {
  it('enforces zero-history table invariant across SQLite, D1, and PostgreSQL schemas', () => {
    const d1Sql = fs.readFileSync(path.join(repoRoot, 'backend/migrations/0001_initial.sql'), 'utf8');
    const pgSql = fs.readFileSync(
      path.join(repoRoot, 'backend/migrations/postgres/0001_initial.sql'),
      'utf8'
    );

    const d1Tables = [...d1Sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/gi)]
      .map((m) => m[1]!.toLowerCase())
      .sort();
    expect(d1Tables).toEqual(['sessions', 'user_api_keys', 'users']);

    const pgTables = [...pgSql.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/gi)]
      .map((m) => m[1]!.toLowerCase())
      .sort();
    expect(pgTables).toEqual(['schema_migrations', 'sessions', 'user_api_keys', 'users']);

    for (const table of [...d1Tables, ...pgTables]) {
      expect(table).not.toMatch(/^(messages|prompts|answers|history|screenshots|images)$/);
    }
  });

  it('keeps Chrome Extension MV3 permissions strictly minimized', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'extension/public/manifest.json'), 'utf8')
    ) as { permissions: string[]; manifest_version: number };

    expect(manifest.manifest_version).toBe(3);
    for (const banned of ['tabs', 'cookies', 'history', 'webRequest', 'management', 'downloads']) {
      expect(manifest.permissions).not.toContain(banned);
    }
  });

  it('preserves OCRYX branding in website HTML and constants', () => {
    const html = fs.readFileSync(path.join(repoRoot, 'website/index.html'), 'utf8');
    expect(html).toContain('OCRYX');
    expect(html).not.toMatch(/STUDY GUIDE/i);

    const constants = fs.readFileSync(path.join(repoRoot, 'website/src/lib/constants.ts'), 'utf8');
    expect(constants).not.toMatch(/STUDY GUIDE/i);
  });

  it('includes complete Phase 9 release documentation', () => {
    for (const rel of [
      'docs/release/release-notes.md',
      'docs/release/troubleshooting.md',
      'docs/infrastructure/database-production.md',
      'docs/infrastructure/vercel-render-production.md',
      'docs/infrastructure/rollback.md',
    ]) {
      expect(fs.existsSync(path.join(repoRoot, rel)), `Missing ${rel}`).toBe(true);
    }
  });
});
