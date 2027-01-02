# OCRYX — Cloudflare Setup (Pages, Workers & D1 Free)

All resources below operate strictly on **Cloudflare Free** (**₹0, no credit card required, hard caps with no automatic overage billing**).

---

## 1. Free-Tier Limits Snapshot (Verified January 2027)

| Resource | Free Quota | Hard Cap / Overages |
|---|---|---|
| **Workers Free** | 100,000 req/day (00:00 UTC reset), 10 ms CPU/invocation, 128 MB memory, 50 subrequests/req | Hard stop (error returned, no billing) |
| **D1 Free** | 5 GB total account storage, 10 DBs, 500 MB max/DB, 5M rows read/day, 100k rows written/day, 7-day Time Travel | Queries fail until 00:00 UTC (no billing) |
| **Pages Free** | Unlimited bandwidth & static requests, 500 builds/month, 1 concurrent build, 20,000 files/site, 25 MiB/file | Build cap only (no billing) |
| **Cron Triggers** | Included on Workers Free (used at `0 */6 * * *` for expired session pruning) | No billing |
| **DNS & HTTPS** | Free Universal SSL on Cloudflare DNS and `*.pages.dev` / `*.workers.dev` | No billing |

---

## 2. D1 Database Setup, Verification, Backup & Restore

> **Approval gate:** Remote D1 commands modify Cloudflare account resources. Do not run without explicit approval.

### Create Database (Remote resource creation)
```bash
cd backend
npx wrangler d1 create ocryx-db
```
Copy the printed `database_id` into `backend/wrangler.toml` replacing `REPLACE_WITH_D1_DATABASE_ID`.

### Apply Initial Migration (Remote DB migration)
```bash
cd backend
npx wrangler d1 migrations apply ocryx-db --remote
```
*(For local simulation: use `--local`.)*

### Verify Schema & Zero-History Invariant (Read-only)
```bash
npx wrangler d1 execute ocryx-db --remote --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```
Expected: `sessions`, `user_api_keys`, `users` (and D1 internal `d1_migrations`).

### Check Row Counts / Health (Read-only)
```bash
npx wrangler d1 execute ocryx-db --remote --command "SELECT 'users' AS tbl, COUNT(*) AS cnt FROM users UNION ALL SELECT 'user_api_keys', COUNT(*) FROM user_api_keys UNION ALL SELECT 'sessions', COUNT(*) FROM sessions;"
```

### Backup D1 Database (Read-only export)
```bash
npx wrangler d1 export ocryx-db --remote --output=./backups/ocryx-d1-$(date +%F).sql
```
*(Store backups securely outside Git. Never commit `.sql` dumps or `.sqlite` files.)*

### Restore D1 From Backup (Destructive — requires explicit approval)
```bash
npx wrangler d1 execute ocryx-db --remote --file=./backups/ocryx-d1-YYYY-MM-DD.sql
```
D1 Free also includes **7-day Time Travel** point-in-time recovery (`npx wrangler d1 time-travel restore ocryx-db --timestamp=...`).

### Exporting Legacy SQLite (Read-only source safety)
```bash
# Source SQLite DB is opened strictly readOnly; API keys are NEVER decrypted.
node backend/scripts/export-sqlite-to-d1.mjs <sourceSqlitePath> ./data/d1-export.sql
```

---

## 3. Workers Rate-Limiting & Cron Notes

- Phase 7 fixed `backend/src/worker.ts` so `WorkerUsageLimiter` is cached at **warm isolate scope** (previously recreated per request).
- Expired limiter buckets and expired D1 sessions are pruned by the free Cron Trigger (`0 */6 * * *`).
- **Remaining limitation:** On Workers Free (no Durable Objects / KV), rate-limit counters are per-isolate rather than globally synchronized across edge PoPs. Cloudflare's built-in WAF/DDoS protection handles edge-level volumetric abuse at ₹0.
