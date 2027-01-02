# Deployment Guide — OCRYX

> Do not deploy or publish without explicit authorization and real credentials configured in a secret manager.

## 1. Backend API Deployment

Deploy `backend/` to any Node.js `>= 20` HTTPS host (e.g., Cloud Run, Railway, Render, Fly.io, or a VM behind a reverse proxy).

Ready-to-use deployment artifacts included in this repo:
- **Docker:** `backend/Dockerfile` (multi-stage Node.js 22 Alpine, non-root `node` user, built-in `/api/health` `HEALTHCHECK`) + `backend/.dockerignore`.
- **Render Blueprint:** `render.yaml` at the repository root (`plan: free`, external PostgreSQL via `DATABASE_URL` secret, zero paid persistent disks; all secrets marked `sync: false`). See [docs/infrastructure/database-production.md](./docs/infrastructure/database-production.md) for Neon PostgreSQL Free setup, migrations, backup, and rollback.

Build & start commands:
```bash
npm run build --workspace=backend
npm run start --workspace=backend
```

Required production environment variables:
- `NODE_ENV=production`
- `PORT=8787` (or host-assigned port)
- `CORS_ORIGINS=https://your-website.example,chrome-extension://<your-extension-id>`
- `DEFAULT_PROVIDER=gemini` (or `anthropic` / `openai`)
- Server API key(s) stored in the host's secret manager (never committed to Git): `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENAI_API_KEY`.
- `ALLOW_BYOK=true` or `false` depending on your product policy.

Verify the running service:
```bash
curl https://api.your-domain.example/api/health
```
Confirm `status: "ok"`, `historyStored: false`, and `aiConfigured: true`.

Note: The included `UsageLimiter` stores anonymous counters in memory. For multi-instance horizontal scaling, replace `UsageLimiter` with a shared Redis/KV counter store (still keeping zero question content).

## 2. Website & `/app` Workspace Deployment (Vercel)

`website/vercel.json` is pre-configured with SPA route rewrites (so `/product`, `/features`, `/technology`, `/privacy`, `/about`, `/contact`, and `/app` resolve cleanly) and hardened security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

Vercel project settings:
- **Root Directory:** `website`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_API_BASE_URL=https://api.your-domain.example` (no trailing slash, no secrets!)

Before going live with a custom domain:
1. Add your final website origin to the backend `CORS_ORIGINS` environment variable.
2. Replace `https://your-domain.example` in `website/public/sitemap.xml` and uncomment the `Sitemap:` line in `website/public/robots.txt`.
3. Optionally add a canonical `<link rel="canonical" ...>` tag in `website/index.html` using your real production domain.

Local production build check:
```bash
npm run build:website
npm run preview --workspace=website
```

## 3. Chrome Extension Packaging

1. Update `extension/public/manifest.json` `host_permissions` to include your HTTPS backend URL (e.g., `"https://api.your-domain.example/*"`).
2. Set the default backend URL in `extension/src/shared/constants.ts` (or let users configure it in Settings).
3. Build:
   ```bash
   npm run build:extension
   ```
4. Zip the contents of `extension/dist/` for Chrome Web Store submission (only when explicitly authorized).
