# OCRYX v1.0.0 — Release Notes & QA Matrix

**Architecture:** Vercel (Frontend) + Render Free (Node.js 22 / Express 5 API) + Neon PostgreSQL Free (`DATABASE_URL`), with local SQLite (`node:sqlite`) for development and preserved Cloudflare Workers + D1 + Pages as an optional future deployment path.  
**Budget:** Strictly **₹0** (no paid upgrades, persistent disks, domains, or automatic billing activated).

---

## Highlights

- **Web Workspace (`website/`):** OCRYX identity (Skull-O logo, blood-red × obsidian theme, cinematic intro), 4 AI modes (**Smart**, **Explain**, **MCQ**, **Code**), multi-account Google auth, encrypted BYOK key management, and responsive desktop/mobile layout.
- **Backend API (`backend/`):** Unified async `OcryxRepository` supporting **Neon PostgreSQL Free** (production), **SQLite** (local dev), and preserved **Cloudflare D1** (optional). AES-256-GCM BYOK encryption with zero-downtime `ENCRYPTION_PREVIOUS_KEYS` rotation, PKCE S256 Google OAuth, CSRF `Origin`/`Referer` guard, strict CORS, `COOKIE_SAME_SITE` support, and Neon scale-to-zero idle-pool error protection.
- **Chrome Extension (`extension/`):** Manifest V3 extension with popup, options page, Shadow-DOM floating assistant, Bearer auth, multi-account sync, and minimal permissions.
- **Windows Desktop Companion / Ghost Mode (`desktop/`):** Electron floating assistant supporting legitimate screen-sharing and desktop study workflows with `contextIsolation`, `sandbox`, strict CSP, Windows DPAPI `safeStorage`, `ocryx://` protocol, and global shortcuts.
- **Zero-History Privacy:** Only `users`, `sessions`, and `user_api_keys` (plus `schema_migrations` in PostgreSQL) are stored — never question text, AI answers, or screenshots.

---

## Honest Release Readiness Matrix

| Area | Status | Evidence / Remaining Blocker |
|---|---|---|
| Backend automated tests | **PASS** | Vitest suite green (103+ unit/contract tests passing) |
| Chrome Extension (MV3) tests & build | **PASS** | 31/31 tests passing; `extension/dist` built cleanly |
| Website typecheck & production build | **PASS** | `website/dist` built cleanly (`index.html`, JS/CSS bundles) |
| Windows Desktop contract checks | **PASS** | `phase4-desktop-contract.test.ts` (5/5); full `desktop/` install/build requires `desktop/node_modules` |
| Security & secret hygiene scan | **PASS** | 0 leaked secret patterns; `npm audit --omit=dev --audit-level=high` green in CI |
| SQLite → PostgreSQL migration tool | **PASS** | Read-only source, `--dry-run`, FK checks, verbatim ciphertext verified locally |
| GitHub Actions CI | **PASS** | `Typecheck, Test & Build` green across all merged PRs |
| Live Neon PostgreSQL integration | **BLOCKED** | Awaiting external Neon Free `TEST_DATABASE_URL` / `DATABASE_URL` |
| Live Vercel + Render deployment URLs | **BLOCKED** | No live `*.vercel.app` / `*.onrender.com` URLs configured in repo |
| Live Google OAuth sign-in | **BLOCKED** | Awaiting separate Google Cloud Console approval + live credentials |
| Live Gemini / OpenAI / Claude calls | **BLOCKED** | Awaiting real user BYOK keys configured in live environment |
| Chrome Web Store / Windows Installer publish | **BLOCKED** | Explicitly excluded until authorized |
