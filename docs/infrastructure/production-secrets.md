# OCRYX — Production Secrets & Environment Inventory

**Security rule:** Never commit secrets, private keys, or `.env` files. Never place private secrets in `website/` (`VITE_*` variables are bundled publicly into client JavaScript).

---

## 1. Public Frontend Variables (Cloudflare Pages)

| Variable | Required? | Example | Exposed to browser? |
|---|---|---|---|
| `VITE_API_BASE_URL` | **Yes (production)** | `https://ocryx-api.<subdomain>.workers.dev` (no trailing slash) | Yes (public URL only) |

---

## 2. Worker Non-Secret Bindings & Vars (`backend/wrangler.toml`)

| Variable / Binding | Required? | Default / Notes |
|---|---|---|
| `DB` (D1 binding) | **Yes** | Bound to `ocryx-db` (`database_id` currently placeholder) |
| `NODE_ENV` | Yes | `"production"` (enforces `Secure` cookies and strict CORS) |
| `FRONTEND_URL` | **Yes** | `https://<project>.pages.dev` (OAuth redirect destination) |
| `CORS_ORIGINS` | **Yes** | Exact comma-separated allowed origins (no `*`) |
| `GOOGLE_REDIRECT_URI` | **Yes** | `https://ocryx-api.<subdomain>.workers.dev/api/auth/google/callback` |
| `COOKIE_SAME_SITE` | Yes | `"Lax"` (same-site / proxy / custom domain) or `"None"` (cross-site `pages.dev` ↔ `workers.dev`) |
| `DEFAULT_PROVIDER` | Yes | `"gemini"` (`gemini` \| `openai` \| `anthropic`) |
| `ALLOW_BYOK` | Yes | `"true"` |
| `SESSION_TTL_DAYS` | Yes | `"14"` |
| `GEMINI_MODEL` | Yes | `"gemini-2.5-flash"` |
| `OPENAI_MODEL` | Yes | `"gpt-4o-mini"` |
| `ANTHROPIC_MODEL` | Yes | `"claude-sonnet-4-6"` |
| `AI_REQUEST_TIMEOUT_MS` | Yes | `"30000"` |
| `AI_MAX_OUTPUT_TOKENS` | Yes | `"1200"` |
| `RATE_LIMIT_WINDOW_MS` | Yes | `"60000"` |
| `RATE_LIMIT_MAX_REQUESTS` | Yes | `"20"` |
| `DAILY_REQUEST_QUOTA` | Yes | `"200"` |
| `MAX_QUESTION_CHARS` | Yes | `"12000"` |
| `MAX_IMAGE_BYTES` | Yes | `"4194304"` |

---

## 3. Worker Secrets (`npx wrangler secret put <NAME>`)

| Secret Name | Required? | Format & Notes |
|---|---|---|
| `ENCRYPTION_MASTER_KEY` | **REQUIRED** | 32-byte AES-256-GCM key as 64 hex chars or base64. **Note:** Name in codebase is `ENCRYPTION_MASTER_KEY` (not `ENCRYPTION_KEY`). |
| `ENCRYPTION_PREVIOUS_KEYS` | Optional | Comma-separated previous 32-byte keys for zero-downtime rotation |
| `GOOGLE_CLIENT_ID` | **REQUIRED for Google Auth** | From Google Cloud Console → OAuth 2.0 Client |
| `GOOGLE_CLIENT_SECRET` | **REQUIRED for OAuth Code Flow** | From Google Cloud Console → OAuth 2.0 Client |
| `GEMINI_API_KEY` | Optional | Server-funded fallback (BYOK users supply their own encrypted key) |
| `OPENAI_API_KEY` | Optional | Server-funded fallback |
| `ANTHROPIC_API_KEY` | Optional | Server-funded fallback |

---

## 4. Generating & Setting Secrets Safely (Run Only After Approval)

Generate a fresh 32-byte encryption master key locally (never paste into chat or commit):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Configure on the Cloudflare Worker (interactive prompt — value never hits shell history or Git):

```bash
cd backend
npx wrangler secret put ENCRYPTION_MASTER_KEY
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

Verify secret names (read-only — never displays values):

```bash
npx wrangler secret list
```
