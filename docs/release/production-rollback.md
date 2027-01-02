# OCRYX — Production Rollback Runbook (Vercel + Render + Neon Free)

## 1. Render Backend Rollback
1. Open Render Dashboard → `ocryx-api` → **Events / Deploys**.
2. Click **Rollback** on the last known-good deploy.
3. Verify health: `node backend/scripts/smoke-test-production.mjs --api https://<your-render-service>.onrender.com`.

## 2. Vercel Frontend Rollback
1. Open Vercel Dashboard → Project → **Deployments**.
2. Click **… → Promote to Production** (or **Instant Rollback**) on the last known-good deployment.

## 3. Neon PostgreSQL Free Backup & Restore
- **Manual backup (before any schema/data change):**
  ```powershell
  pg_dump "$env:DATABASE_URL" --format=plain --no-owner --no-acl -f "./backups/ocryx-pg-$(Get-Date -Format yyyy-MM-dd).sql"
  ```
- **Restore from backup:**
  ```powershell
  psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f "./backups/ocryx-pg-YYYY-MM-DD.sql"
  ```
- **Point-in-Time Restore (Free tier):** Up to **6 hours** in Neon Console → Branches → **Restore**.

## 4. Encryption Key Rotation Rollback
- Never delete an old `ENCRYPTION_MASTER_KEY` while rows encrypted with it exist.
- Place previous 32-byte key(s) in `ENCRYPTION_PREVIOUS_KEYS` (comma-separated) so existing BYOK credentials stay readable during rotation or rollback.

## 5. Alternative Deployment Path (Preserved)
- Local SQLite development (`DATABASE_URL` unset, `DATABASE_PATH=./data/ocryx.sqlite`) remains intact.
- Cloudflare Workers + D1 + Pages artifacts from Phases 6 & 7 remain preserved in `backend/src/worker.ts`, `backend/wrangler.toml`, `backend/migrations/0001_initial.sql`, `website/public/_redirects`, and `website/public/_headers`.
