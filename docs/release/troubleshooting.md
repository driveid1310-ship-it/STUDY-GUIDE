# OCRYX — Production Troubleshooting Guide

## 1. Cross-Site Session Cookies Not Sent (`*.vercel.app` ↔ `*.onrender.com`)
- **Symptom:** Login succeeds on `/api/auth/google/callback`, but `/api/auth/me` returns `{ authenticated: false }`.
- **Cause:** `*.vercel.app` and `*.onrender.com` are distinct eTLD+1 sites, so browsers block `SameSite=Lax` cookies on cross-site `fetch()`.
- **Fix:** Set `COOKIE_SAME_SITE=None` on Render (`NODE_ENV=production` ensures `Secure; HttpOnly` is emitted). Keep `CORS_ORIGINS` set strictly to the exact Vercel HTTPS origin.

## 2. Neon PostgreSQL Cold Start / Idle Disconnect
- **Symptom:** First request after >5 minutes of idle time takes ~1 second or logs `postgres_idle_client_error`.
- **Cause:** Neon Free automatically suspends compute after 5 minutes of inactivity.
- **Fix:** Expected behavior on Free tier. `PostgresOcryxRepository` sets `connectionTimeoutMillis: 15_000` and registers `pool.on('error')` so idle disconnects never crash the Render process.

## 3. `/api/health` Returns `503` (`databaseOk: false`)
- Check that `DATABASE_URL` is set in Render Environment (pooled connection string with `sslmode=require`).
- Verify Neon project compute is active and within Free tier limits (100 CU-hours/mo, 1 GB storage).

## 4. `DECRYPTION_FAILED` After Changing `ENCRYPTION_MASTER_KEY`
- Put the **old** 32-byte key into `ENCRYPTION_PREVIOUS_KEYS` (comma-separated if rotating multiple times).
- OCRYX decrypts existing keys using `ENCRYPTION_PREVIOUS_KEYS` automatically; re-saving a key re-encrypts it under the new `ENCRYPTION_MASTER_KEY`.

## 5. Google OAuth `redirect_uri_mismatch` or `invalid_state`
- Confirm `GOOGLE_REDIRECT_URI` matches the Authorized redirect URI in Google Cloud Console **character-for-character** (exact scheme, host, path, no trailing slash).
- Ensure cookies are enabled and HTTPS is used in production (`NODE_ENV=production`).

## 6. Chrome Extension Cannot Reach Production API
- Open Extension Options → set **Backend API URL** to the HTTPS Render URL.
- For production store packaging, add the exact Render HTTPS origin to `host_permissions` in `extension/public/manifest.json`.

## 7. Windows Ghost Mode Not Opening `ocryx://` Deep Links
- Verify `ocryx://` protocol registration (single-instance lock handles deep links when already running).
- Check Windows DPAPI `safeStorage` availability when running inside restricted environments.

## 8. Rollback
- See [rollback.md](../infrastructure/rollback.md), [production-rollback.md](../infrastructure/production-rollback.md), and [database-production.md](../infrastructure/database-production.md).
