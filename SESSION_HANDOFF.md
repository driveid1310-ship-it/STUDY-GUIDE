# OCRYX — Session Handoff

**Updated:** 2026-12-31T20:16:30+05:30  
**Project root:** `C:\Users\Atharva\.gemini\antigravity\scratch\STUDY-GUIDE`  
**GitHub repository:** https://github.com/driveid1310-ship-it/STUDY-GUIDE (`public`, wiki disabled)

---

## 1. Exact Git & PR History

- **`main`:** `39b70cc` — all prior PRs (#1–#11) merged cleanly:
  - PR #9 (`75d8fe3`): Global **OCRYX** rebrand (logo & intro preserved).
  - PR #10 (`bcd837d`): Backend Google Auth, AES-256-GCM encrypted key vault, key rotation (`ENCRYPTION_PREVIOUS_KEYS`), CSRF Origin guard, zero-history SQLite store, restart persistence test.
  - PR #11 (`39b70cc`): Website `AuthProvider`, `/settings` vault UI, official Get API Key links, `/app` synced provider selector, Render persistent disk (`/var/data/ocryx.sqlite`), extension account sync UI (no local BYOK input).
- **Active Phase 8 branch:** `feat/phase8-uat-and-readiness` (branched off `main` `39b70cc`).

---

## 2. Phase 8 Completed Deliverables

- **Online SQLite backup utility (`backend/scripts/backup-db.mjs`):** Uses Node 22 `node:sqlite` `VACUUM INTO` for consistent WAL-safe backups. Verified against a real temp database file (`Backup created: ... (8192 bytes)`, `Restored: {"val":"verified"}`).
- **Real-world UAT guide (`UAT_TEST_PLAN.md`):** Step-by-step Google Cloud Console OAuth 2.0 setup, Gemini/OpenAI/Claude live acceptance matrix across all 4 modes, Chrome extension production-build QA checklist, SQLite backup/restore & key rotation runbook.
- **Live Browser UAT (`http://localhost:4173` + backend `http://localhost:8787`):**
  - `/` (`1440×900`): Verified `OCRYX` branding, title (`OCRYX — Academic AI Intelligence`), exact prism diamond logo, `OC [diamond] RYX` hero, Blood Red × Obsidian Black identity intact.
  - `/settings` (`1440×900`): Verified protected route gate, honest Google OAuth setup notice, `GET /api/auth/config` & `/api/auth/me` returning `200 OK`.
  - `/app` (`1440×900` & `390×844`): Verified `GET /api/health` (`200 OK`, `service: "ocryx-api"`, `aiConfigured: false`, `historyStored: false`), `PROVIDER KEY MISSING`, `SIGN IN / API KEYS` link, Sample Demo Mode (`B. Mitochondria`), clean mobile **`2×2`** mode tab grid, **0 console errors**, **0 failed requests**, **0 horizontal overflow**.

---

## 3. External Credentials / Manual Actions Still Required

1. **Google OAuth 2.0:** Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `FRONTEND_URL` (no `.env` present in this environment).
2. **Production encryption key:** Generate and set 32-byte `ENCRYPTION_MASTER_KEY` before running with `NODE_ENV=production`.
3. **Live AI provider inference:** Add Gemini, OpenAI, and/or Claude API keys in `/settings` (or `.env`) and run Section 2 of `UAT_TEST_PLAN.md`.
4. **Physical Chrome & Google Docs testing:** Load `extension/dist` at `chrome://extensions` and complete Section 3 of `UAT_TEST_PLAN.md`.
5. **Production deployment:** Not executed (awaiting authorization, Render Starter plan for persistent disk, and custom domain).
