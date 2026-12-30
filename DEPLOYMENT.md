# Deployment Guide — STUDY GUIDE

> Do not deploy or publish without explicit authorization and real credentials configured in a secret manager.

## 1. Backend API Deployment

Deploy `backend/` to any Node.js `>= 20` HTTPS host (e.g., Cloud Run, Railway, Render, Fly.io, or a VM behind a reverse proxy).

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
- Server API key(s) stored in the host's secret manager (never committed to Git).
- `ALLOW_BYOK=true` or `false` depending on your product policy.

Note: The included `UsageLimiter` stores anonymous counters in memory. For multi-instance horizontal scaling, replace `UsageLimiter` with a shared Redis/KV counter store (still keeping zero question content).

## 2. Chrome Extension Packaging

1. Update `extension/public/manifest.json` `host_permissions` to include your HTTPS backend URL (e.g., `"https://api.studyguide.example/*"`).
2. Set the default backend URL in `extension/src/shared/constants.ts` (or let users configure it in Settings).
3. Build:
   ```bash
   npm run build:extension
   ```
4. Zip the contents of `extension/dist/` for Chrome Web Store submission.

## 3. Optional Website Deployment

Build static files:
```bash
npm run build:website
```
Deploy `website/dist/` to any static HTTPS host (Cloudflare Pages, Netlify, Vercel, or S3/CloudFront).
