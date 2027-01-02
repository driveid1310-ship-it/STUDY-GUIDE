# OCRYX — Production Database Architecture (Neon PostgreSQL Free)

**Status (Phase 8.1):** Implementation, migrations, exporter, and Render Free config complete.  
**Not yet performed:** External Neon account creation, live `DATABASE_URL` provisioning, live PostgreSQL integration test run (no `TEST_DATABASE_URL` or local Postgres/Docker in this environment), or production data migration.

---

## 1. Selected Database & Verified Free-Tier Limits

**Selected production database:** **Neon PostgreSQL Free** (with Render Free Node.js 22 / Express 5 backend).  
**Cost:** **₹0 / $0 per month — no credit card required.**

Verified against official Neon documentation:
- **Storage:** 1 GB per project (OCRYX stores only `users`, `sessions`, `user_api_keys` — zero prompt/answer/image history).
- **Compute:** 100 CU-hours per project per month (autoscales up to 2 CU / ~8 GB RAM).
- **Scale-to-zero:** Automatically suspends after **5 minutes** of inactivity (adds ~300 ms–1 s cold start on the next query; handled via `connectionTimeoutMillis: 15_000`).
- **Branches:** Up to 10 branches per project.
- **Connection pooling:** Built-in PgBouncer pooled connection strings (backend pool configured with `max: 5`).
- **Egress:** 5 GB per project per month.
- **Restore history (PITR):** 6-hour window on Free plan.
- **Billing safety:** No credit card required; no automatic overage charges without manual upgrade to a paid plan.

---

## 2. Unified Database Adapter Architecture

All backends share the single async `OcryxRepository` interface (`backend/src/db/repository.ts`):

| Environment | Adapter | Driver | Selection Rule |
|---|---|---|---|
| **Render Production** | `PostgresOcryxRepository` (`backend/src/db/postgres.ts`) | `pg` (`Pool` + TLS) | `DATABASE_URL` is set |
| **Local Development / Tests** | `SqliteOcryxRepository` (`backend/src/db/sqlite.ts`) wrapping `OcryxDatabase` (`backend/src/db.ts`) | Node 22 `node:sqlite` | `DATABASE_URL` is unset (uses `DATABASE_PATH`) |
| **Cloudflare Workers (Optional Future Path)** | `D1OcryxRepository` (`backend/src/db/d1.ts`) | Cloudflare D1 | Preserved untouched |

Zero business logic is duplicated across authentication, session isolation, BYOK encryption, or provider routes.

---

## 3. Environment Variables

| Variable | Required? | Purpose |
|---|---|---|
| `DATABASE_URL` | **Yes (Render Free prod)** | Pooled PostgreSQL connection string (`postgres://...` with `sslmode=require`). Set as a secret (`sync: false`). **Never log or commit.** |
| `DATABASE_PATH` | Local dev only | Path to SQLite file (default `./data/ocryx.sqlite`). Ignored when `DATABASE_URL` is set. |
| `ENCRYPTION_MASTER_KEY` | **Yes (prod)** | 32-byte AES-256-GCM master key (64 hex chars or base64). |
| `ENCRYPTION_PREVIOUS_KEYS` | Optional | Comma-separated previous keys for zero-downtime key rotation. |

### SSL & Connection Pooling
- Remote hosts and `sslmode=require` automatically enforce `ssl: { rejectUnauthorized: true }`.
- Plaintext connections are only allowed for `localhost` / `127.0.0.1` (local dev/CI).
- Pool settings: `max: 5`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 15_000`.
- On failure, `/api/health` returns `503` with `{ status: "degraded", database: "postgres", databaseOk: false }` — never leaking `DATABASE_URL` or credentials.

---

## 4. Schema Migrations (Versioned & Non-Destructive)

Canonical migration: `backend/migrations/postgres/0001_initial.sql`.

Tables created (zero-history invariant):
- `schema_migrations` (`version`, `applied_at`)
- `users` (`id`, `google_sub` UNIQUE, `email` UNIQUE, `name`, `picture`, `default_provider`, `settings_version`, timestamps)
- `sessions` (`id_hash`, `user_id` FK `ON DELETE CASCADE`, `expires_at`, timestamps, `user_agent_hash`) + indexes `idx_sessions_user_id`, `idx_sessions_expires_at`
- `user_api_keys` (`(user_id, provider)` PK, `user_id` FK `ON DELETE CASCADE`, `encrypted_key`, `iv`, `auth_tag`, `key_hint`, `status`, timestamps)

`PostgresOcryxRepository.init()` runs automatically on server startup inside an explicit `BEGIN` / `COMMIT` / `ROLLBACK` transaction and skips migrations already recorded in `schema_migrations`. No destructive `DROP` or reset is ever executed.

---

## 5. SQLite → PostgreSQL Migration Tool (Read-Only Source)

> **Approval gate:** Do **not** run against real production data without explicit user authorization.

```bash
# 1. Back up the source SQLite database first
node backend/scripts/backup-db.mjs /path/to/ocryx.sqlite /path/to/backup.sqlite

# 2. Dry-run validate row counts & FK integrity (writes no file, never decrypts keys)
node backend/scripts/export-sqlite-to-postgres.mjs /path/to/backup.sqlite ./data/postgres-export.sql --dry-run

# 3. Export repeatable transactional upsert SQL (copies ciphertext/iv/auth_tag verbatim)
node backend/scripts/export-sqlite-to-postgres.mjs /path/to/backup.sqlite ./data/postgres-export.sql

# Optional: include active sessions
node backend/scripts/export-sqlite-to-postgres.mjs /path/to/backup.sqlite ./data/postgres-export.sql --include-sessions

# 4. Import into PostgreSQL (after approval & schema init)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ./data/postgres-export.sql
```

---

## 6. Backup, Restore & Rollback

- **Backup (PostgreSQL):**
  ```bash
  pg_dump "$DATABASE_URL" --format=plain --no-owner --no-acl -f ./backups/ocryx-pg-$(date +%F).sql
  ```
  *(Store backups outside Git; never commit `.sql` dumps.)*
- **Restore (PostgreSQL):**
  ```bash
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ./backups/ocryx-pg-YYYY-MM-DD.sql
  ```
- **Neon Free PITR:** 6-hour restore history inside the Neon Console.
- **Rollback to SQLite:** Unset `DATABASE_URL` and provide `DATABASE_PATH` (on persistent storage). Because AES-256-GCM payloads are stored identically, existing encrypted keys remain readable with the same `ENCRYPTION_MASTER_KEY`.

---

## 7. Live PostgreSQL Integration Test

Set `TEST_DATABASE_URL` pointing to a **temporary test database/branch** (never production!) and run:

```bash
TEST_DATABASE_URL="postgres://..." npm run test --workspace=backend
```

This executes the real PostgreSQL integration test suite in `backend/tests/phase8-1-postgres.test.ts` (skipped automatically when `TEST_DATABASE_URL` is unset).
