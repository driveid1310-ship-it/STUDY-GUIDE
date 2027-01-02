/**
 * Safe read-only SQLite -> Cloudflare D1 SQL export utility.
 *
 * - Opens source SQLite database strictly in `readOnly` mode (never modifies source).
 * - NEVER decrypts or logs encrypted API keys — copies raw ciphertext/iv/auth_tag verbatim.
 * - Verifies foreign key integrity before emitting SQL.
 * - Emits deterministic INSERT OR REPLACE statements compatible with `wrangler d1 execute --file=...`.
 *
 * Usage:
 *   node backend/scripts/export-sqlite-to-d1.mjs <sourceSqlitePath> <outputSqlPath> [--include-sessions]
 *
 * IMPORTANT: Do NOT run against production user data without explicit authorization.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function sqlValue(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) throw new Error(`Invalid numeric value in export: ${val}`);
    return String(val);
  }
  const str = String(val).replace(/'/g, "''");
  return `'${str}'`;
}

function buildInsert(table, columns, row) {
  const vals = columns.map((col) => sqlValue(row[col])).join(', ');
  return `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${vals});`;
}

export function exportSqliteToD1Sql(sourcePath, outputPath, options = {}) {
  const includeSessions = Boolean(options.includeSessions);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Source SQLite database not found: ${sourcePath}`);
  }

  const db = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    const users = db
      .prepare(
        `SELECT id, google_sub, email, name, picture, default_provider, settings_version, created_at, updated_at, last_login_at
           FROM users ORDER BY created_at ASC, id ASC`
      )
      .all();

    const userIds = new Set(users.map((u) => String(u.id)));

    const apiKeys = db
      .prepare(
        `SELECT user_id, provider, encrypted_key, iv, auth_tag, key_hint, status, last_tested_at, updated_at
           FROM user_api_keys ORDER BY user_id ASC, provider ASC`
      )
      .all();

    for (const k of apiKeys) {
      if (!userIds.has(String(k.user_id))) {
        throw new Error(`Integrity error: orphaned user_api_keys row for user_id=${k.user_id}`);
      }
    }

    const sessions = includeSessions
      ? db
          .prepare(
            `SELECT id_hash, user_id, expires_at, created_at, last_refreshed_at, user_agent_hash
               FROM sessions ORDER BY created_at ASC, id_hash ASC`
          )
          .all()
      : [];

    for (const s of sessions) {
      if (!userIds.has(String(s.user_id))) {
        throw new Error(`Integrity error: orphaned sessions row for user_id=${s.user_id}`);
      }
    }

    const lines = [
      '-- OCRYX SQLite -> Cloudflare D1 Export',
      `-- Generated: ${new Date().toISOString()}`,
      `-- Counts: users=${users.length}, user_api_keys=${apiKeys.length}, sessions=${sessions.length}`,
      '-- Note: Encrypted API keys are exported as raw AES-256-GCM ciphertext (never decrypted).',
      '',
      'PRAGMA foreign_keys = ON;',
      '',
    ];

    const userCols = [
      'id',
      'google_sub',
      'email',
      'name',
      'picture',
      'default_provider',
      'settings_version',
      'created_at',
      'updated_at',
      'last_login_at',
    ];
    for (const row of users) lines.push(buildInsert('users', userCols, row));

    if (apiKeys.length > 0) lines.push('');
    const keyCols = [
      'user_id',
      'provider',
      'encrypted_key',
      'iv',
      'auth_tag',
      'key_hint',
      'status',
      'last_tested_at',
      'updated_at',
    ];
    for (const row of apiKeys) lines.push(buildInsert('user_api_keys', keyCols, row));

    if (sessions.length > 0) lines.push('');
    const sessionCols = [
      'id_hash',
      'user_id',
      'expires_at',
      'created_at',
      'last_refreshed_at',
      'user_agent_hash',
    ];
    for (const row of sessions) lines.push(buildInsert('sessions', sessionCols, row));

    lines.push('');

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');

    return {
      users: users.length,
      userApiKeys: apiKeys.length,
      sessions: sessions.length,
      outputPath,
    };
  } finally {
    db.close();
  }
}

// Run as CLI if executed directly
const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && invokedPath.endsWith('export-sqlite-to-d1.mjs')) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const includeSessions = process.argv.includes('--include-sessions');
  const sourcePath = args[0] ?? process.env.DATABASE_PATH ?? './data/ocryx.sqlite';
  const outputPath = args[1] ?? './data/d1-export.sql';

  const summary = exportSqliteToD1Sql(sourcePath, outputPath, { includeSessions });
  console.log(
    `Exported SQLite -> D1 SQL: ${summary.outputPath} (users=${summary.users}, user_api_keys=${summary.userApiKeys}, sessions=${summary.sessions})`
  );
}
