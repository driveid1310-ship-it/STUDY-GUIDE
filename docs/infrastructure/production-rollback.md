# OCRYX — Production Rollback Plan

See also [rollback.md](./rollback.md) for the Phase 6 migration rollback baseline.

## 1. Preserved Safety Nets
- Legacy `render.yaml` (Node 22 + Express 5 + persistent SQLite disk) is untouched.
- Legacy `website/vercel.json` (SPA rewrite + security headers) is untouched.
- `backend/scripts/export-sqlite-to-d1.mjs` opens SQLite strictly in `readOnly` mode.
- Web Crypto AES-256-GCM and Node `node:crypto` share the identical `{ ciphertext, iv, authTag }` format, so encrypted keys work on **both** runtimes with the same `ENCRYPTION_MASTER_KEY`.

## 2. Rollback Procedures

### Worker API rollback (Cloudflare internal)
1. Inspect recent deployments:
   ```bash
   cd backend
   npx wrangler deployments list
   ```
2. Roll back immediately to the last known-good version:
   ```bash
   npx wrangler rollback
   ```

### Pages rollback (Cloudflare internal)
- Open Cloudflare Dashboard → Workers & Pages → `<project>` → Deployments → **Rollback to this deployment**.

### Full fallback to Legacy Render + Vercel
1. Point frontend `VITE_API_BASE_URL` (or DNS) back to Render / Vercel.
2. Restore traffic to the Render service (`GET /api/health`).
3. If data was written to D1 during the trial, export before cutting back:
   ```bash
   npx wrangler d1 export ocryx-db --remote --output=./backups/d1-rollback-dump.sql
   ```
4. Update Chrome Extension Options and Ghost Mode `backendUrl` back to the Render HTTPS URL.

### D1 point-in-time recovery (Free tier: 7 days)
```bash
npx wrangler d1 time-travel restore ocryx-db --timestamp=<ISO_TIMESTAMP>
```
