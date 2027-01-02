# OCRYX — Phase 10 Production Deployment Report

**Product:** OCRYX (`driveid1310-ship-it/STUDY-GUIDE`)  
**Verified Baseline:** `origin/main` at `2fe90bf` (Phases 6–9 merged, CI green)  
**Target Architecture:** Vercel (Frontend) + Render Free (Node.js 22 / Express 5) + Neon PostgreSQL Free  
**Budget:** Strictly **₹0** (no paid services, disks, domains, or billing activation)

---

## 1. Environment Access Inspection (Phase 10.1 — Independently Verified)

| Check | Result | Evidence |
|---|---|---|
| `origin/main` matches `2fe90bf` | **PASS** | `git fetch origin main` confirmed `2fe90bf` |
| Isolated worktree created | **PASS** | `STUDY-GUIDE-phase10-wt` on `feat/phase10-production-launch` |
| `neonctl` / `vercel` / `render` / `psql` CLIs | **Absent** | All returned `False` in environment check |
| `DATABASE_URL` / `TEST_DATABASE_URL` | **Unset** | Boolean check returned `False` |
| `NEON_API_KEY` / `RENDER_API_KEY` / `VERCEL_TOKEN` | **Unset** | Boolean check returned `False` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | **Unset** | Boolean check returned `False` |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | **Unset** | Boolean check returned `False` |

---

## 2. Phase 10 Status Matrix

| Phase | Item | Status | Notes |
|---|---|---|---|
| **10.1** | Repository, docs, configs & external access audit | **PASS** | Verified `2fe90bf`, `render.yaml` (`plan: free`, `DATABASE_URL`), `website/vercel.json`, `.env.example`, zero secret leakage |
| **10.2** | Neon PostgreSQL Free provisioning & live `TEST_DATABASE_URL` suite | **BLOCKED** | No Neon account access, `neonctl`, or `TEST_DATABASE_URL` in this environment |
| **10.3** | Render Free backend deployment & live health check | **BLOCKED** | No Render account access or `RENDER_API_KEY`; live URL unknown |
| **10.4** | Vercel frontend deployment & live route check | **BLOCKED** | No Vercel account access or `VERCEL_TOKEN`; live URL unknown |
| **10.5** | Google OAuth live sign-in / callback verification | **BLOCKED** | Requires separate Google Cloud Console approval + live credentials + deployed URLs |
| **10.6** | Live Gemini / OpenAI / Claude BYOK (4 modes) | **BLOCKED** | Requires real user BYOK keys configured inside deployed OCRYX |
| **10.7** | Automated pre-launch QA (unit/contract/builds/audit) | **PASS** | Baseline verified on `2fe90bf` (107 passed \| 1 skipped backend, 31/31 extension, 0 vulnerabilities); smoke test script added |
| **10.7** | Live production QA & persistence across restart | **NOT TESTED** | Awaits Phases 10.2–10.6 |

---

## 3. Exact Manual Handoff Checklist (In Order, ₹0 Budget)

### Step 1 — Provision Neon PostgreSQL Free ($0, no credit card)
1. Sign in at `https://console.neon.tech` and create a free project (`ocryx`, Free plan).
2. Create a separate **test** branch for integration tests and keep **main** for production.
3. Copy the **pooled** connection string (`sslmode=require`) for the test branch and run locally:
   ```powershell
   $env:TEST_DATABASE_URL="<pooled-test-branch-url>"
   npm run test --workspace=backend
   Remove-Item Env:TEST_DATABASE_URL
   ```
4. Confirm the live PostgreSQL test in `backend/tests/phase8-1-postgres.test.ts` passes (108/108, 0 skipped).

### Step 2 — Deploy Render Free Backend (`render.yaml`)
1. Connect `driveid1310-ship-it/STUDY-GUIDE` in Render using Blueprint `render.yaml` (`plan: free`, **no** persistent disk).
2. Generate a 32-byte `ENCRYPTION_MASTER_KEY` locally (never paste into chat):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Set secrets in Render Dashboard → Environment:
   - `DATABASE_URL` (Neon **production** pooled URL, `sslmode=require`)
   - `ENCRYPTION_MASTER_KEY`
   - `FRONTEND_URL` (`https://<your-vercel-project>.vercel.app`)
   - `CORS_ORIGINS` (`https://<your-vercel-project>.vercel.app`)
   - `COOKIE_SAME_SITE` (`None` for cross-site `*.vercel.app` ↔ `*.onrender.com`, or `Lax` if using a same-site custom domain)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (`https://<your-render-service>.onrender.com/api/auth/google/callback`)
4. Deploy and confirm `PostgresOcryxRepository.init()` applies `0001_initial` automatically.

### Step 3 — Deploy Vercel Frontend (`website/vercel.json`)
1. Import `driveid1310-ship-it/STUDY-GUIDE` in Vercel:
   - Root Directory: `website`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variable: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com` (no trailing slash)
2. Deploy.

### Step 4 — Run Read-Only Production Smoke Test
```powershell
node backend/scripts/smoke-test-production.mjs `
  --api https://<your-render-service>.onrender.com `
  --web https://<your-vercel-project>.vercel.app
```

### Step 5 — Google OAuth & Live BYOK Verification
1. In Google Cloud Console → OAuth 2.0 Client, add:
   - Authorized JavaScript origin: `https://<your-vercel-project>.vercel.app`
   - Authorized redirect URI: `https://<your-render-service>.onrender.com/api/auth/google/callback`
2. Complete the checklist in [production-smoke-test.md](./production-smoke-test.md).
