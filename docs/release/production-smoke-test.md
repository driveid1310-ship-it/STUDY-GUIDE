# OCRYX — Production Smoke Test Checklist

## 1. Automated Read-Only HTTP Smoke Test

Run after deploying Render and Vercel (sends zero secrets, performs zero mutations):

```powershell
node backend/scripts/smoke-test-production.mjs `
  --api https://<your-render-service>.onrender.com `
  --web https://<your-vercel-project>.vercel.app
```

Expected:
- `GET /api/health`: HTTP `200`, `status=ok`, `db=postgres`, `dbOk=true`, `historyStored=false`
- Security headers: `x-content-type-options: nosniff`, `cache-control: no-store`
- CORS: `access-control-allow-origin` matches exact Vercel origin
- `GET /api/providers`: includes `gemini`, `openai`, `anthropic`
- `GET /api/auth/config`: HTTP `200` (`googleConfigured`, `googleOAuthConfigured`)
- `GET /`: HTTP `200`, contains `OCRYX`, `nosniff`

## 2. Browser QA Checklist (Desktop & Mobile)

- [ ] Homepage (`/`) loads with Skull-O logo, cinematic intro, blood-red × obsidian theme, 0 console errors
- [ ] Deep links (`/product`, `/features`, `/technology`, `/privacy`, `/about`, `/contact`, `/app`, `/settings`) resolve without 404
- [ ] Mobile viewport (`390×844`): clean layout, no horizontal overflow
- [ ] Google Sign-In completes PKCE S256 redirect and persists across refresh
- [ ] Account switching isolates saved settings and encrypted keys
- [ ] Logout clears active session cleanly without affecting other saved accounts

## 3. Live BYOK Provider Matrix (All 4 Modes)

Test using your own API keys saved inside `/settings` (never pasted into chat or logs):

| Provider | Smart | Explanation | MCQ | Code | Invalid Key Error | No Silent Fallback |
|---|---|---|---|---|---|---|
| Gemini | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| OpenAI | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Anthropic Claude | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

## 4. Client Compatibility

- [ ] **Chrome Extension (MV3):** Options Backend URL → live Render HTTPS URL; popup + floating assistant + Bearer auth + logout
- [ ] **Windows Ghost Mode (Electron):** Settings `backendUrl` → live Render HTTPS URL; DPAPI `safeStorage`, `ocryx://` protocol, shortcuts, session isolation
