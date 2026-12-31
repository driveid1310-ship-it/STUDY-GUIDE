# OCRYX — Phase 8 Real-World Integration & UAT Plan

This document provides the exact manual acceptance steps for items requiring external credentials (**Google Cloud Console OAuth**, **Gemini / OpenAI / Anthropic API keys**), **physical Chrome**, or **production hosting authorization**.

---

## 1. Google Cloud Console OAuth 2.0 Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
2. Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
3. Configure **Authorized JavaScript origins**:
   - Local: `http://localhost:5173` (and `http://localhost:4173` if previewing)
   - Production: `https://<your-frontend-domain>`
4. Configure **Authorized redirect URIs** (must match `GOOGLE_REDIRECT_URI` **exactly**):
   - Local: `http://localhost:8787/api/auth/google/callback`
   - Production: `https://<your-backend-domain>/api/auth/google/callback`
5. Generate a 32-byte encryption master key:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
6. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `FRONTEND_URL`, and `ENCRYPTION_MASTER_KEY` to `.env` (never commit `.env`).

### Google Auth Acceptance Checks
- [ ] Unauthenticated `GET /settings` displays the protected sign-in gate.
- [ ] Clicking **Continue with Google** completes PKCE OAuth and redirects back to `/settings?signed_in=1`.
- [ ] First sign-in creates a user record; refreshing the browser keeps the session active (`GET /api/auth/me` returns `authenticated: true`).
- [ ] Signing out revokes the DB session row and clears the `ocryx_session` cookie.
- [ ] Signing back in returns the existing account with all saved provider keys and default provider intact.

---

## 2. Live AI Provider Acceptance Matrix

Official key generation pages (also linked directly inside `/settings`):
- **Google Gemini:** https://aistudio.google.com/app/apikey
- **OpenAI:** https://platform.openai.com/api-keys
- **Anthropic Claude:** https://console.anthropic.com/settings/keys

| Check | Expected Result | Gemini | OpenAI | Claude |
| --- | --- | :---: | :---: | :---: |
| Save key in `/settings` | Shows `connected` + masked `••••xxxx`; plaintext never in response/logs/storage | [ ] | [ ] | [ ] |
| Click **Test Connection** | Returns `200 OK` + latency ms; invalid key marks status `invalid` (`400`) | [ ] | [ ] | [ ] |
| **MCQ Only** mode in `/app` | Returns option letter + exact answer text only | [ ] | [ ] | [ ] |
| **Code** mode in `/app` | Clean fenced syntax-highlighted code block | [ ] | [ ] | [ ] |
| **Explanation** mode in `/app` | Step-by-step derivation, formula, and final result | [ ] | [ ] | [ ] |
| **Smart** mode in `/app` | Correctly classifies input and adapts format | [ ] | [ ] | [ ] |
| Set as Default + reload | Persists across logout/login and across second device | [ ] | [ ] | [ ] |
| Switch provider in `/app` | Uses synced key without re-entering credentials | [ ] | [ ] | [ ] |
| Remove key in `/settings` | Deletes row from `user_api_keys`; status returns `disconnected` | [ ] | [ ] | [ ] |

---

## 3. Chrome Extension Production Build QA

Build: `npm run build:extension` → load `extension/dist` via `chrome://extensions` → **Developer mode** → **Load unpacked**.

- [ ] Confirm name **OCRYX** in `chrome://extensions`, popup header, and options page.
- [ ] Confirm sole keyboard command `toggle-ocryx` (`Ctrl+Shift+A` / `Command+Shift+A`) in `chrome://extensions/shortcuts`.
- [ ] Test **ON → OFF → ON** transition, popup sync, `OFF` badge, and clean empty session on reactivation.
- [ ] Open Options → **OCRYX Account & Encrypted API Keys**: verify **no local BYOK key input** exists, **Sign In with Google ↗** opens `/settings`, **Refresh Sync** pulls synced default provider & connected key hints, and **Sign Out** revokes session cleanly.
- [ ] Test in a real Google Docs document and verify honest canvas fallback prompt (`Ctrl+C` copy/paste).

---

## 4. Production Database Backup & Restore Procedure

Render blueprint (`render.yaml`) mounts a **1 GB persistent disk** at `/var/data` (`DATABASE_PATH=/var/data/ocryx.sqlite`) on the `starter` plan.

**Create an online backup (safe while running in WAL mode):**
```bash
node backend/scripts/backup-db.mjs /var/data/ocryx.sqlite /var/data/backups/ocryx-$(date +%F).sqlite
```

**Restore from backup:**
1. Stop the backend service so no active writers hold locks.
2. Replace `/var/data/ocryx.sqlite` (and remove stale `-wal`/`-shm` files if present).
3. Start the backend and verify `GET /api/health` returns `200 OK`.

**Key rotation:**
1. Move the old `ENCRYPTION_MASTER_KEY` into `ENCRYPTION_PREVIOUS_KEYS`.
2. Set a new 32-byte `ENCRYPTION_MASTER_KEY`.
3. Restart — existing keys continue decrypting seamlessly via `decryptSecretWithFallback()`.
