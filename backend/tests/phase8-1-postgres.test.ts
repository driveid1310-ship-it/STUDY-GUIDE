import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config.js';
import { decryptSecret, decryptSecretWithFallback, encryptSecret } from '../src/crypto.js';
import { OcryxDatabase } from '../src/db.js';
import { createRepository } from '../src/db/factory.js';
import {
  type PgClientLike,
  type PgPoolLike,
  PostgresOcryxRepository,
  resolvePgSslConfig,
} from '../src/db/postgres.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const exportScriptPath = path.resolve(repoRoot, 'backend/scripts/export-sqlite-to-postgres.mjs');

function makeRecordingPool(handler?: (text: string, values?: unknown[]) => { rows: Record<string, unknown>[]; rowCount: number | null }) {
  const queries: Array<{ text: string; values?: unknown[] }> = [];
  const defaultHandler = () => ({ rows: [], rowCount: 0 });
  const run = handler ?? defaultHandler;

  const client: PgClientLike = {
    query: vi.fn(async (text: string, values?: unknown[]) => {
      queries.push({ text, values });
      return run(text, values) as never;
    }),
    release: vi.fn(),
  };

  const pool: PgPoolLike = {
    query: vi.fn(async (text: string, values?: unknown[]) => {
      queries.push({ text, values });
      return run(text, values) as never;
    }),
    connect: vi.fn(async () => client),
    end: vi.fn(async () => {}),
  };

  return { pool, client, queries };
}

describe('OCRYX Phase 8.1 — PostgreSQL Adapter, Factory & Migration Contract', () => {
  it('enforces TLS certificate validation for remote Postgres and allows plaintext only on localhost', () => {
    expect(resolvePgSslConfig('postgres://user:pass@ep-cool-name.us-east-2.aws.neon.tech/neondb')).toEqual({
      rejectUnauthorized: true,
    });
    expect(resolvePgSslConfig('postgres://user:pass@host.example/db?sslmode=require')).toEqual({
      rejectUnauthorized: true,
    });
    expect(resolvePgSslConfig('postgres://postgres:postgres@localhost:5432/ocryx')).toBe(false);
    expect(resolvePgSslConfig('postgres://postgres:postgres@127.0.0.1:5432/ocryx')).toBe(false);
  });

  it('selects Postgres repository when DATABASE_URL is set, otherwise SQLite', async () => {
    const base = {
      ...loadConfig(),
      encryptionMasterKey: Buffer.alloc(32, 7),
      databasePath: ':memory:',
    };

    const sqliteRepo = createRepository({ ...base, databaseUrl: undefined });
    expect(sqliteRepo.dialect).toBe('sqlite');
    await sqliteRepo.close?.();

    const pgRepo = createRepository({
      ...base,
      databaseUrl: 'postgres://postgres:postgres@localhost:5432/ocryx',
    });
    expect(pgRepo.dialect).toBe('postgres');
    await pgRepo.close?.();
  });

  it('applies idempotent versioned schema migration inside a transaction on init()', async () => {
    let migrated = false;
    const { pool, client, queries } = makeRecordingPool((text) => {
      if (text.includes('SELECT version FROM schema_migrations')) {
        return { rows: migrated ? [{ version: '0001_initial' }] : [], rowCount: migrated ? 1 : 0 };
      }
      if (text.includes('INSERT INTO schema_migrations')) {
        migrated = true;
      }
      return { rows: [], rowCount: 0 };
    });

    const repo = new PostgresOcryxRepository(pool);
    await repo.init();
    expect(migrated).toBe(true);
    expect(queries.some((q) => q.text === 'BEGIN')).toBe(true);
    expect(queries.some((q) => q.text === 'COMMIT')).toBe(true);
    expect(client.release).toHaveBeenCalledTimes(1);

    // Second call skips migration SQL because version is already recorded
    queries.length = 0;
    await repo.init();
    expect(queries.some((q) => q.text.includes('CREATE TABLE IF NOT EXISTS users'))).toBe(false);
  });

  it('rolls back transaction and releases client on write failure', async () => {
    const { pool, client, queries } = makeRecordingPool((text) => {
      if (text.includes('UPDATE users SET settings_version')) {
        throw new Error('simulated write error');
      }
      return { rows: [], rowCount: 0 };
    });

    const repo = new PostgresOcryxRepository(pool);
    const enc = encryptSecret('sk-test-rollback-1234', Buffer.alloc(32, 2));
    await expect(repo.upsertUserApiKey('u-1', 'openai', enc, '••••1234')).rejects.toThrow(
      'simulated write error'
    );
    expect(queries.some((q) => q.text === 'ROLLBACK')).toBe(true);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('uses parameterized $1..$N queries for user lookup and SQL-injection payloads', async () => {
    const { pool, queries } = makeRecordingPool(() => ({ rows: [], rowCount: 0 }));
    const repo = new PostgresOcryxRepository(pool);
    const hostileInput = "' OR 1=1; DROP TABLE users; --";
    await repo.getUserById(hostileInput);
    expect(queries[0]?.text).toBe('SELECT * FROM users WHERE id = $1 LIMIT 1');
    expect(queries[0]?.values).toEqual([hostileInput]);
  });

  it('reports degraded health check cleanly without exposing errors or connection URLs', async () => {
    const { pool } = makeRecordingPool(() => {
      throw new Error('connection refused to secret-host.neon.tech');
    });
    const repo = new PostgresOcryxRepository(pool);
    const res = await repo.healthCheck();
    expect(res).toEqual({ ok: false, dialect: 'postgres' });
  });

  it('validates SQLite -> PostgreSQL migration exporter dry-run and verbatim ciphertext export', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ocryx-pg-export-'));
    const srcPath = path.join(tmpDir, 'source.sqlite');
    const outSqlPath = path.join(tmpDir, 'export.sql');
    const key = crypto.randomBytes(32);

    try {
      const legacy = new OcryxDatabase(srcPath);
      const { user } = legacy.upsertGoogleUser({
        googleSub: 'pg-export-sub-1',
        email: 'pguser@ocryx.test',
        name: "O'Connor User",
      });
      const encrypted = encryptSecret('sk-pg-export-secret-4321', key);
      legacy.upsertUserApiKey(user.id, 'anthropic', encrypted, '••••4321');
      legacy.createSession(user.id, 60_000, 'vitest');
      legacy.close();

      const { exportSqliteToPostgresSql } = await import(exportScriptPath);

      // Dry-run validates without writing file
      const dry = exportSqliteToPostgresSql(srcPath, outSqlPath, {
        dryRun: true,
        includeSessions: true,
      });
      expect(dry.users).toBe(1);
      expect(dry.userApiKeys).toBe(1);
      expect(dry.sessions).toBe(1);
      expect(fs.existsSync(outSqlPath)).toBe(false);

      // Real export writes repeatable transactional SQL with untouched ciphertext
      const real = exportSqliteToPostgresSql(srcPath, outSqlPath, { includeSessions: true });
      expect(real.outputPath).toBe(outSqlPath);

      const sql = fs.readFileSync(outSqlPath, 'utf8');
      expect(sql).toContain('BEGIN;');
      expect(sql).toContain('COMMIT;');
      expect(sql).toContain('ON CONFLICT (id) DO UPDATE SET');
      expect(sql).toContain('ON CONFLICT (user_id, provider) DO UPDATE SET');
      expect(sql).toContain("O''Connor User");
      expect(sql).toContain(encrypted.ciphertext);
      expect(sql).not.toContain('sk-pg-export-secret-4321');

      // Verify original key still decrypts cleanly with same master key
      expect(decryptSecret(encrypted, key)).toBe('sk-pg-export-secret-4321');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

// Live PostgreSQL integration suite — runs ONLY when TEST_DATABASE_URL points to a real test DB/branch.
const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
describe.skipIf(!testDbUrl)('OCRYX Phase 8.1 — Live PostgreSQL Integration', () => {
  it('connects, migrates idempotently, isolates accounts, rotates keys, handles optimistic locking, prunes expired sessions, and cleans up', async () => {
    const repo = new PostgresOcryxRepository(testDbUrl!);
    const oldKey = crypto.randomBytes(32);
    const newKey = crypto.randomBytes(32);
    try {
      await repo.init();
      // Repeatable migration check
      await repo.init();
      expect((await repo.healthCheck()).ok).toBe(true);

      const u1 = await repo.upsertGoogleUser({
        googleSub: `it-sub-1-${Date.now()}`,
        email: `it1-${Date.now()}@ocryx.test`,
        name: 'Integration User 1',
      });
      const u2 = await repo.upsertGoogleUser({
        googleSub: `it-sub-2-${Date.now()}`,
        email: `it2-${Date.now()}@ocryx.test`,
        name: 'Integration User 2',
      });

      const sess = await repo.createSession(u1.user.id, 60_000, 'pg-integration');
      expect((await repo.getSessionWithUser(sess.rawToken))?.user.id).toBe(u1.user.id);
      expect(await repo.refreshSession(sess.rawToken, 120_000)).toBeTruthy();

      // Expired session pruning
      const expired = await repo.createSession(u2.user.id, -10_000, 'pg-expired');
      await repo.pruneExpiredSessions();
      expect(await repo.getSessionWithUser(expired.rawToken)).toBeNull();

      // Encrypted BYOK storage + key rotation fallback + account isolation
      const enc = encryptSecret('sk-live-pg-test-9999', oldKey);
      const saved = await repo.upsertUserApiKey(u1.user.id, 'openai', enc, '••••9999');
      expect(saved.settingsVersion).toBe(2);
      expect(await repo.getUserApiKey(u2.user.id, 'openai')).toBeNull();
      const loaded = await repo.getUserApiKey(u1.user.id, 'openai');
      expect(decryptSecret(loaded!.encrypted, oldKey)).toBe('sk-live-pg-test-9999');
      const rotated = decryptSecretWithFallback(loaded!.encrypted, newKey, [oldKey]);
      expect(rotated.plaintext).toBe('sk-live-pg-test-9999');
      expect(rotated.usedPreviousKey).toBe(true);

      expect((await repo.updateDefaultProvider(u1.user.id, 'gemini', 1)).ok).toBe(false);
      expect((await repo.updateDefaultProvider(u1.user.id, 'anthropic', 2)).ok).toBe(true);

      await repo.deleteSession(sess.rawToken);
      expect(await repo.getSessionWithUser(sess.rawToken)).toBeNull();
    } finally {
      await repo.close();
    }
  });
});
