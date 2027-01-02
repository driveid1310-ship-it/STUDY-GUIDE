# OCRYX — Cloudflare Target Architecture

**Status:** Code & configuration complete in Phase 6. **No production deployment has occurred.**

---

## 1. Architecture Overview

| Component | Legacy (Retained until verified) | Target (Cloudflare Free, ₹0) |
|---|---|---|
| **Web Frontend** | Vercel (`website/vercel.json`) | Cloudflare Pages (`website/public/_redirects`, `_headers`) |
| **Backend API** | Render Starter (`render.yaml`, Node 22 + Express 5) | Cloudflare Workers (`backend/src/worker.ts`, `backend/wrangler.toml`) |
| **Database** | SQLite file on Render disk (`node:sqlite`) | Cloudflare D1 (`backend/migrations/0001_initial.sql`, `backend/src/db/d1.ts`) |
| **Crypto** | Node `node:crypto` AES-256-GCM | Web Crypto `crypto.subtle` AES-256-GCM (byte-compatible) |
| **Session Pruning** | `setInterval` in `src/index.ts` | Free Workers Cron Trigger (`0 */6 * * *`) |
| **HTTPS / DNS** | Vercel / Render managed | Cloudflare Free TLS (automatic on `*.pages.dev` & `*.workers.dev`) |

---

## 2. Shared Business Logic (Zero Duplication)

The Workers API (`backend/src/workers/handler.ts`) directly reuses the existing framework-agnostic modules:

- `backend/src/providers/{gemini,openai,anthropic,types,index}.ts` — already pure `fetch` + `AbortController`
- `backend/src/prompts.ts` — all 4 AI modes (`smart`, `explanation`, `mcq`, `code`) and `extractDetectedType`
- `backend/src/middleware/validate.ts` — Zod v4 request validation and base64 image normalization
- `backend/src/logger.ts` — privacy-first structured logger with secret/content redaction

Only runtime-specific layers have Workers counterparts:

- `backend/src/db/repository.ts` — shared async `OcryxRepository` interface
- `backend/src/db/d1.ts` — Cloudflare D1 implementation (`prepare().bind()`, `batch()` atomic writes)
- `backend/src/workers/webCrypto.ts` — Web Crypto AES-256-GCM (`{ ciphertext, iv, authTag }` byte-compatible with Node)
- `backend/src/workers/rateLimit.ts` — isolate-scoped non-content rate limiter

`backend/src/worker.ts` and all files under `backend/src/workers/` and `backend/src/db/d1.ts` contain **zero `node:*` imports**.

---

## 3. Incompatibility Findings (Node.js Backend → Workers)

| Area | Existing Node.js Implementation | Workers Incompatibility | Solution |
|---|---|---|---|
| HTTP server | Express 5 + Helmet + `app.listen` | Workers use Fetch API (`fetch(req, env)`) | Pure Web-Standards `handleWorkerRequest` |
| Database | `node:sqlite` (`DatabaseSync`, `fs.mkdirSync`, WAL) | No filesystem or `node:sqlite` in Workers | `D1OcryxRepository` + `0001_initial.sql` |
| Cryptography | `node:crypto` (`createCipheriv`, `timingSafeEqual`) | Avoids `nodejs_compat` overhead | Pure Web Crypto (`crypto.subtle`) with identical base64 payload format |
| Background timer | `setInterval` (`pruneTimer.unref()`) | Workers are stateless per request | Free Cron Trigger calling `pruneExpiredSessions()` |
| Rate limit IP | `req.ip` / `req.socket.remoteAddress` | No Node socket object | `cf-connecting-ip` header (hashed) |
| Abort handling | Express `res.on('close')` | Standard Web `request.signal` | Passed directly into `adapter.generate({ signal })` |

---

## 4. Security & Authentication Preservation

- **Google OAuth:** Authorization Code + PKCE `S256` + CSRF `state` validation (`safeEqualWeb`).
- **Session cookies:** `HttpOnly`, `Secure` (production), `SameSite=Lax` default (`COOKIE_SAME_SITE=None` opt-in for cross-site testing).
- **Bearer auth:** Supported unchanged for Chrome extension and Ghost Mode desktop clients.
- **CSRF defense-in-depth:** `Origin`/`Referer` allowlist guard on cookie-authenticated mutations; Bearer requests exempt.
- **BYOK encryption:** AES-256-GCM, 12-byte random IV per save, 128-bit auth tag, zero-downtime `ENCRYPTION_PREVIOUS_KEYS` rotation.
- **Cross-runtime ciphertext compatibility:** Verified by automated tests in both directions (Node → Web Crypto and Web Crypto → Node).
- **Zero prompt history:** Only `users`, `sessions`, and `user_api_keys` tables exist.

---

## 5. Cookie Domain Note (`*.pages.dev` ↔ `*.workers.dev`)

Because `pages.dev` and `workers.dev` are distinct eTLD+1 domains:

1. **Recommended (same-site, `SameSite=Lax`):**
   - Attach a custom domain you already own on Cloudflare DNS Free (e.g., `ocryx.<domain>` + `api.ocryx.<domain>`), **OR**
   - Proxy `/api/*` through a Cloudflare Pages Function / Service Binding to the `ocryx-api` Worker.
2. **Testing fallback (`COOKIE_SAME_SITE=None`):**
   - Set `COOKIE_SAME_SITE=None` on the Worker (requires HTTPS `Secure`, enforced in production) and configure `CORS_ORIGINS` strictly to your exact `https://<project>.pages.dev` origin.
3. **Chrome Extension & Ghost Mode:**
   - Use `Authorization: Bearer <token>`, so they are completely unaffected by cookie `SameSite` rules.
