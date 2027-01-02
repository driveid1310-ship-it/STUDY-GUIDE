# OCRYX — Rollback Procedure (Cloudflare → Legacy Render + Vercel)

Both legacy configurations (`render.yaml` and `website/vercel.json`) and the existing Node.js + `node:sqlite` backend (`backend/src/index.ts`, `backend/src/app.ts`, `backend/src/db.ts`) are **fully preserved** during Phase 6.

---

## 1. Before Cutover

- Keep the Render SQLite backup safe (`backend/scripts/backup-db.mjs`).
- Never delete the original Render persistent disk or Vercel project until Cloudflare has passed full live verification (Phase 8).
- Keep previous Google OAuth redirect URIs registered during the transition window.

---

## 2. Immediate Rollback Triggers

Roll back immediately if any of the following occur in production:
- Elevated 5xx errors or D1 query failures.
- Google OAuth callback failures or broken session cookies.
- Decryption failures for existing BYOK API keys.
- Unexpected CPU/request limit exhaustion on Workers Free.

---

## 3. Rollback Steps

1. **Frontend:** Point users / DNS back to the Vercel deployment (`website/vercel.json`) or set `VITE_API_BASE_URL` back to the Render API URL and redeploy Pages.
2. **Backend API:** Re-enable traffic to the Render Node.js service (`render.yaml`, `GET /api/health`).
3. **Database:** The original SQLite file on Render was never modified by `export-sqlite-to-d1.mjs` (read-only). If new users/keys were written to D1 during the trial, export from D1:
   ```bash
   npx wrangler d1 export ocryx-db --remote --output=./d1-rollback-dump.sql
   ```
   and review/import carefully before restoring.
4. **Encryption keys:** Because Web Crypto and Node `node:crypto` share the exact same `{ ciphertext, iv, authTag }` AES-256-GCM base64 format, encrypted API keys remain decryptable on **both** runtimes with the same `ENCRYPTION_MASTER_KEY` and `ENCRYPTION_PREVIOUS_KEYS`.
5. **Clients:** Update Chrome Extension Options and Ghost Mode Desktop `backendUrl` back to the Render HTTPS URL (Bearer tokens issued by either runtime work on whichever database holds the session hash).
6. **Clean up:** Only after rollback stability is confirmed, optionally remove or pause the Cloudflare Worker route/deployment.
