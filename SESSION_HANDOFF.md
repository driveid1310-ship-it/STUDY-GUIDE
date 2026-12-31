# OCRYX — Session Handoff

**Updated:** 2026-12-31T19:51:15+05:30  
**Project root:** `C:\Users\Atharva\.gemini\antigravity\scratch\STUDY-GUIDE`  
**GitHub repository:** https://github.com/driveid1310-ship-it/STUDY-GUIDE (`public`, wiki disabled)

---

## 1. Completed OCRYX Upgrade Stages

1. **Global Rebranding (`feat/ocryx-rebrand`, PR #9):**
   - Renamed product references across `backend/`, `extension/`, `website/`, `manifest.json`, metadata, docs, and `package.json` from `STUDY GUIDE` to **`OCRYX`**.
   - Preserved `website/src/components/BrandMark.tsx` **EXACTLY unchanged** and preserved the **HomePage hero/intro layout**.
2. **Backend Auth, Encryption & Sync (`feat/ocryx-auth-and-keys`, PR #10):**
   - Added AES-256-GCM credential encryption (`backend/src/crypto.ts`) with random 12-byte IVs, authenticated GCM tags, and masked 4-char key hints.
   - Added zero-history SQLite account store (`backend/src/db.ts` using Node 22 built-in `node:sqlite`): `users`, `sessions` (SHA-256 hashed opaque tokens), `user_api_keys` (encrypted at rest) — **zero** question/answer/image history tables.
   - Added Google OAuth 2.0 PKCE + CSRF-state flow and ID-token verification (`backend/src/routes/auth.ts`, `backend/src/middleware/auth.ts`).
   - Added authenticated API key CRUD, connection test, and optimistic-concurrency preference sync (`backend/src/routes/settings.ts`).
   - Integrated synced encrypted user keys automatically across **all 4 modes** (`mcq`, `code`, `explanation`, `smart`) in `POST /api/solve`.
   - Hardened CORS (`credentials: true`, `Authorization` header) and secret redaction in `logger.ts`.
3. **Website Auth, `/settings` & `/app` Sync (`feat/ocryx-website-settings`, PR #11):**
   - Added `AuthProvider` (`website/src/lib/auth.tsx`) and credentialed API client (`website/src/lib/api.ts`).
   - Added dedicated protected **`/settings`** page (`website/src/pages/SettingsPage.tsx`) for managing **Gemini**, **OpenAI**, and **Anthropic Claude** keys simultaneously, with **Get API Key** buttons opening official pages in new tabs:
     - Gemini: `https://aistudio.google.com/app/apikey`
     - OpenAI: `https://platform.openai.com/api-keys`
     - Claude: `https://console.anthropic.com/settings/keys`
   - Connected `/app` (`AppWorkspacePage.tsx`) to synced account providers & `defaultProvider` across all 4 modes without re-entering credentials.
   - Updated `website/public/sitemap.xml`, `.env.example`, and `render.yaml`.

---

## 2. Verification Summary

- **`npm run typecheck`:** **0 errors** across `backend`, `extension`, `website`.
- **`npm test`:** Backend **28/28 passed** (`22` core/provider + `1` HTTP E2E + `5` auth/crypto/isolation/sync/4-mode); Extension **13/13 passed** (**41 total**).
- **`npm run build`:** Passed (`backend/dist`, `extension/dist`, `website/dist`).
- **`npm audit --audit-level=low`:** **`0 vulnerabilities`**.
- **Logo & Intro:** `BrandMark.tsx` untouched (`git diff` empty); hero layout preserved.

---

## 3. Manual Configuration Needed for Live Production

1. **Generate `ENCRYPTION_MASTER_KEY`:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. **Google Cloud Console OAuth 2.0:**
   - Create OAuth Client ID (Web application).
   - Add authorized redirect URI matching `GOOGLE_REDIRECT_URI` (local: `http://localhost:8787/api/auth/google/callback`).
   - Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `FRONTEND_URL` in backend `.env` / Render env vars.
3. **Optional live provider keys:** Users can connect their own encrypted keys directly inside `/settings` once Google Sign-In is configured, or set server-wide `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`.
4. **Merge PR #9 → PR #10 → PR #11** into `main` once GitHub Actions checks are green.
