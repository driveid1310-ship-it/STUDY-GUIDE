# OCRYX — Cloudflare Migration Runbook

**Phase 6 Status:** All code, schema, scripts, configs, and tests are complete.  
**Not yet performed (requires explicit user approval):** Creating Cloudflare account resources, running remote D1 migrations, setting production secrets, deploying Pages/Workers, changing OAuth redirect URIs, or migrating real user data.

---

## 1. Prerequisites

- A free Cloudflare account (no credit card required for Pages Free, Workers Free, D1 Free).
- Node.js 22+ and `npm ci`.
- Wrangler invoked via `npx wrangler` (not added to production dependencies).

```bash
npx wrangler login
```

---

## 2. Database Setup (Cloudflare D1 Free)

1. Create the D1 database:
   ```bash
   cd backend
   npx wrangler d1 create ocryx-db
   ```
2. Copy the returned `database_id` into `backend/wrangler.toml` (replace `REPLACE_WITH_D1_DATABASE_ID`).
3. Apply the initial migration:
   ```bash
   npx wrangler d1 migrations apply ocryx-db --remote
   ```
   (For local testing, use `--local`.)

### Optional: Exporting Existing SQLite Data (Read-Only)

Never run against production user data without explicit authorization.

```bash
# Always back up first using existing utility
node backend/scripts/backup-db.mjs /path/to/ocryx.sqlite /path/to/backup.sqlite

# Export SQL without modifying source DB and without decrypting API keys
node backend/scripts/export-sqlite-to-d1.mjs /path/to/backup.sqlite ./data/d1-export.sql

# Optional: include active sessions
node backend/scripts/export-sqlite-to-d1.mjs /path/to/backup.sqlite ./data/d1-export.sql --include-sessions

# Import into D1
npx wrangler d1 execute ocryx-db --remote --file=./data/d1-export.sql
```

Verify row counts after import:

```bash
npx wrangler d1 execute ocryx-db --remote --command "SELECT 'users' AS tbl, COUNT(*) AS cnt FROM users UNION ALL SELECT 'user_api_keys', COUNT(*) FROM user_api_keys UNION ALL SELECT 'sessions', COUNT(*) FROM sessions;"
```

---

## 3. Configure Worker Secrets (Never Commit!)

```bash
cd backend
npx wrangler secret put ENCRYPTION_MASTER_KEY
# Optional for key rotation (comma-separated previous 32-byte keys):
# npx wrangler secret put ENCRYPTION_PREVIOUS_KEYS

npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET

# Optional server-funded provider fallbacks (BYOK works without these):
# npx wrangler secret put GEMINI_API_KEY
# npx wrangler secret put OPENAI_API_KEY
# npx wrangler secret put ANTHROPIC_API_KEY
```

---

## 4. Deploy Backend Worker

Update `[vars]` in `backend/wrangler.toml`:
- `FRONTEND_URL` — your Pages URL (e.g., `https://ocryx.pages.dev`)
- `CORS_ORIGINS` — comma-separated allowed exact origins
- `GOOGLE_REDIRECT_URI` — `https://ocryx-api.<subdomain>.workers.dev/api/auth/google/callback`
- `COOKIE_SAME_SITE` — `"Lax"` (same-site / custom domain / proxy) or `"None"` (cross-site `pages.dev` ↔ `workers.dev`)

Deploy:

```bash
cd backend
npx wrangler deploy
```

Verify health endpoint:

```bash
curl https://ocryx-api.<subdomain>.workers.dev/api/health
```

Expected response includes `"status": "ok"`, `"runtime": "cloudflare-workers"`, `"historyStored": false`.

---

## 5. Deploy Website (Cloudflare Pages Free)

- **Build command:** `npm run build --workspace=website`
- **Build output directory:** `website/dist`
- **Environment variable:** `VITE_API_BASE_URL=https://ocryx-api.<subdomain>.workers.dev` (no trailing slash)

Cloudflare Pages automatically applies:
- `website/public/_redirects` — SPA deep-link fallback (`/* /index.html 200`)
- `website/public/_headers` — security headers and asset caching

---

## 6. Google OAuth Redirect URI Update

In Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client:
- Add Authorized redirect URI: `https://ocryx-api.<subdomain>.workers.dev/api/auth/google/callback`
- Add Authorized JavaScript origin: `https://ocryx.pages.dev`
- Keep the existing Render/localhost redirect URIs until cutover is fully verified.

---

## 7. Chrome Extension & Ghost Mode Compatibility

- **Chrome Extension (MV3):**
  - Default URL remains `http://localhost:8787` for local dev.
  - Users can point `Backend API URL` in Options to the deployed HTTPS Worker URL.
  - Before publishing a production build, add the exact deployed Worker HTTPS origin to `host_permissions` in `extension/public/manifest.json`.
  - Uses `Authorization: Bearer <token>` (unaffected by cookie `SameSite`).
- **Ghost Mode Desktop (Electron):**
  - Default URL remains `http://localhost:8787` for local dev.
  - Configurable in app settings (`backendUrl`, `webAppUrl`); persisted via Electron `safeStorage` (DPAPI) and `ghost-state.json`.
  - `ocryx://` protocol, global shortcuts (`Ctrl+Shift+G` / `Ctrl+Shift+F`), and minimal preload IPC bridge remain completely unchanged.

---

## 8. Local Development

- Existing Node.js + SQLite dev workflow continues to work unchanged:
  - `npm run dev:backend`
  - `npm run dev:website`
  - `npm run dev:extension`
- Optional local Worker simulation:
  - `cd backend && npx wrangler d1 migrations apply ocryx-db --local && npx wrangler dev`
