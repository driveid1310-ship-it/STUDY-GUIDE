# Security — STUDY GUIDE

## Implemented Controls

- **Server-side secret management:** Provider API keys live exclusively in server environment variables (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`). No secrets are bundled in the extension or website, and `.env` is ignored by Git.
- **Minimal extension permissions:** Manifest V3 requests only `storage`, `activeTab`, and `contextMenus`. No `history`, `cookies`, `tabs`, or `webRequest` permissions.
- **Strict Extension CSP:** `script-src 'self'; object-src 'self'; base-uri 'self';` — no `eval()`, no `unsafe-eval`, no remote script loading.
- **XSS prevention:** Both the popup and the Shadow-DOM floating assistant render prose and syntax-highlighted code strictly via React nodes / `document.createTextNode` and `textContent` — never `innerHTML` or `dangerouslySetInnerHTML`.
- **HTTP security headers:** Express uses `helmet` and disables `x-powered-by`.
- **CORS restrictions:** Production backend restricts origins to the configured `CORS_ORIGINS` list plus valid `chrome-extension://<32-char-id>` origins.
- **Input validation & size limits:** Zod validates all payloads, modes, model IDs, MIME types (`png`, `jpeg`, `webp`, `gif`), and base64 image sizes (`MAX_IMAGE_BYTES`).
- **Rate limiting & quotas:** Per-window rate limits and daily quotas mitigate abuse using hashed identifiers only.
- **Safe error handling:** Stack traces, raw upstream bodies, and API keys are never returned to clients or logged.
- **No content logging:** `logger.ts` strips content and credential keys.
- **Request timeouts:** All outbound AI provider fetches use `AbortController` timeouts (`AI_REQUEST_TIMEOUT_MS`).

## Optional BYOK Security Trade-Off

If `ALLOW_BYOK=true` and a student enters a personal API key in extension Settings:
- The key is stored locally in `chrome.storage.local` (accessible to the extension and local machine profile).
- It is transmitted per request via the `X-Provider-Api-Key` header to the configured backend URL.
- **Always use HTTPS** in production so keys and questions are encrypted in transit.
- Only enter a BYOK key if you trust the operator of the configured backend URL.

## Production Checklist

- Serve the backend exclusively over **HTTPS**.
- Update `extension/public/manifest.json` `host_permissions` to your production API origin instead of localhost.
- Restrict `CORS_ORIGINS` to your deployed extension ID and website domain.
- Set `NODE_ENV=production`.
- Run `npm audit` periodically and update dependencies.
