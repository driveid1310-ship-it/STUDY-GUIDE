# OCRYX — Active Production Architecture: Vercel + Render

**Decision (Phase 8):** **Vercel (frontend) + Render (backend API) + SQLite (`node:sqlite`)** is the **active production architecture for OCRYX**.  
**Cloudflare status:** The completed Phase 6 & Phase 7 Cloudflare Workers/D1/Pages implementation is **preserved in the repository as an optional future deployment path** (Wrangler OAuth repeatedly timed out; no Cloudflare resources were provisioned).

---

## 1. Configured Repository Artifacts

| Layer | Config / Entry Point | Notes |
|---|---|---|
| **Web Frontend** | `website/vercel.json` | Root directory `website`, build `npm run build`, output `dist`, SPA rewrite `/* -> /index.html`, hardened security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`). |
| **Backend API** | `render.yaml`, `backend/Dockerfile`, `backend/src/index.ts` | Node.js 22 LTS, Express 5, `GET /api/health` health check, `build: npm ci && npm run build --workspace=backend`, `start: npm run start --workspace=backend`. |
| **Database** | `backend/src/db.ts`, `backend/scripts/backup-db.mjs` | Zero-history SQLite (`users`, `sessions`, `user_api_keys` ONLY — no stored prompts, answers, or images). Production path: `/var/data/ocryx.sqlite`. |
| **Secrets & Encryption** | `ENCRYPTION_MASTER_KEY`, `ENCRYPTION_PREVIOUS_KEYS` | AES-256-GCM with 12-byte random IV, auth tag, zero-downtime key rotation. All secrets marked `sync: false` in `render.yaml`. |
| **Optional Future Path** | `backend/src/worker.ts`, `backend/wrangler.toml`, `backend/migrations/0001_initial.sql`, `website/public/_redirects`, `website/public/_headers` | Preserved untouched from Phases 6 & 7. |

---

## 2. Actual Production URLs & Status

No live `*.vercel.app` or `*.onrender.com` URLs are committed in this repository (`git grep` returned 0 matches). Configure them in Vercel and Render dashboards — never hardcode secrets or invent URLs.

| Service | Configured URL in Repo | Live Verification |
|---|---|---|
| **Vercel Frontend** | Not yet committed | Pending external Vercel project URL / deployment |
| **Render Backend API** | Not yet committed | Pending external Render service URL / deployment |

---

## 3. Cross-Site Cookie Fix (`COOKIE_SAME_SITE`)

`*.vercel.app` and `*.onrender.com` are different eTLD+1 sites. Phase 8 added `COOKIE_SAME_SITE` support to the active Node.js/Express backend (`backend/src/config.ts`, `backend/src/middleware/auth.ts`):

- **Default (`COOKIE_SAME_SITE=Lax`):** Safe for same-site custom domains (`ocryx.<domain>` + `api.ocryx.<domain>`) and local dev.
- **Cross-site (`COOKIE_SAME_SITE=None`):** Emits `SameSite=None; Secure; HttpOnly` **only when `NODE_ENV=production`** (enforced over HTTPS). Required if the Vercel frontend calls a separate `*.onrender.com` hostname with `credentials: 'include'`.
- **Safety:** In non-production (`NODE_ENV !== 'production'`), `COOKIE_SAME_SITE=None` is safely downgraded to `SameSite=Lax`.
- **OAuth temp cookies (`ocryx_oauth_state`, `ocryx_oauth_verifier`):** Remain `SameSite=Lax` (top-level GET redirect flow).
- **Chrome Extension & Ghost Mode:** Use `Authorization: Bearer <token>`, unaffected by `SameSite`.

---

## 4. Database Persistence vs. ₹0 Budget (Honest Finding)

`render.yaml` specifies:

```yaml
plan: starter
disk:
  name: ocryx-data
  mountPath: /var/data
  sizeGB: 1
```

- **Important:** Render persistent disks require the **paid `starter` plan or higher** — they are **not** available on Render's Free plan.
- On Render Free, local SQLite files are **ephemeral** and wiped on restart, redeploy, or spin-down — which violates persistent session and encrypted API-key storage.
- Do **not** deploy persistent user records to `/tmp` or an ephemeral Render Free filesystem.
- No paid upgrade or billing was activated in Phase 8. Resolving persistent SQLite hosting within **₹0** requires either (a) an existing free persistent host/account you already have, (b) revisiting the preserved Cloudflare Free (D1 + Workers + Pages) path once authenticated, or (c) explicitly approving a paid Render Starter plan.

---

## 5. Manual Release Blockers (Not Modified Without Approval)

1. Confirm actual live Vercel frontend URL and Render backend URL (if services already exist).
2. Decide on persistent database hosting under the **₹0** constraint (Render Starter disk requires payment; Render Free disk is ephemeral).
3. Configure secrets in Render dashboard (`ENCRYPTION_MASTER_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, `GOOGLE_REDIRECT_URI`, and `COOKIE_SAME_SITE=None` if using cross-site `*.vercel.app` ↔ `*.onrender.com`).
4. Set `VITE_API_BASE_URL` in Vercel project settings to the Render HTTPS URL (no trailing slash).
5. Approve and update Google Cloud Console OAuth **Authorized JavaScript origins** and **Authorized redirect URIs** (`<render-api-url>/api/auth/google/callback`).
6. Run live end-to-end verification for Google OAuth, Gemini, OpenAI, Anthropic Claude, Chrome Extension (MV3), and Windows Ghost Mode (`ocryx://`).
