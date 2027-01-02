# OCRYX — Production Readiness & Go-Live Checklist

## A. Completed in Phase 7 (Local / Repo)
- [x] Phase 6 merge `eab490a` verified on `origin/main`
- [x] Warm-isolate `WorkerUsageLimiter` caching fixed in `backend/src/worker.ts`
- [x] Missing D1 binding guard (`500 SERVICE_MISCONFIGURED`) added in `backend/src/worker.ts`
- [x] Read-only preflight validator added (`backend/scripts/check-production-readiness.mjs`)
- [x] Secret hygiene scan passed with 0 leaked patterns
- [x] Zero-history D1 schema verified (`users`, `sessions`, `user_api_keys` only)
- [x] Legacy rollback configs preserved (`render.yaml`, `website/vercel.json`, `backend/src/db.ts`)
- [x] Backend tests, Extension tests, typechecks, and production builds passing
- [x] All documentation completed under `docs/infrastructure/`

## B. Blocked Behind Explicit User Approval (Production Actions)
- [ ] Confirm Cloudflare account login (`npx wrangler whoami`)
- [ ] Create remote D1 Free database (`npx wrangler d1 create ocryx-db`)
- [ ] Update `backend/wrangler.toml` with real `database_id` and production origins
- [ ] Apply remote D1 migration (`npx wrangler d1 migrations apply ocryx-db --remote`)
- [ ] Set `ENCRYPTION_MASTER_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` via `wrangler secret put`
- [ ] Deploy Workers API (`npx wrangler deploy`)
- [ ] Deploy Cloudflare Pages Free (`website/dist` with `VITE_API_BASE_URL`)
- [ ] Register production callback URI & JS origin in Google Cloud Console
- [ ] Run Phase 8 live verification (Google OAuth, Gemini, OpenAI, Claude across all 4 modes)
- [ ] Verify Chrome Extension MV3 & Ghost Mode desktop against live HTTPS Worker URL
- [ ] Only after Phase 8 passes: decide whether to decommission legacy Render/Vercel configs

## C. Google Cloud Console Checklist (Do Not Change Without Approval)
- [ ] OAuth consent screen configured (`openid email profile` scopes)
- [ ] Authorized JavaScript origin: `https://<project>.pages.dev`
- [ ] Authorized redirect URI: `https://ocryx-api.<subdomain>.workers.dev/api/auth/google/callback`
- [ ] Existing `localhost` and Render URIs kept during transition window
