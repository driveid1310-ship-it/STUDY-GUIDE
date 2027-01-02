# OCRYX — Production Deployment Runbook (Cloudflare Free, Strictly ₹0)

**Status:** Phase 7 — Prepared, **NOT deployed**.  
**Budget:** Strictly **₹0** (Pages Free + Workers Free + D1 Free + free `*.pages.dev` / `*.workers.dev` HTTPS).  
**Approval gate:** Every remote command below requires explicit user approval before execution.

---

## 1. Command Classification

| Command | Classification | Reversibility | Cost |
|---|---|---|---|
| `node backend/scripts/check-production-readiness.mjs` | **Read-only / Local-only** | N/A | ₹0 |
| `npm run typecheck && npm test && npm run build` | **Local-only** | N/A | ₹0 |
| `npx wrangler whoami` | **Read-only** | N/A | ₹0 |
| `npx wrangler d1 create ocryx-db` | **Remote resource creation** | Reversible (`d1 delete`) | ₹0 |
| `npx wrangler d1 migrations apply ocryx-db --remote` | **Remote database migration** | Backup/Time Travel (7d) | ₹0 |
| `npx wrangler secret put <NAME>` | **Remote secret configuration** | Reversible (`secret delete`/overwrite) | ₹0 |
| `npx wrangler deploy` | **Production deployment** | Reversible (rollback / redeploy) | ₹0 |
| Cloudflare Pages project deploy | **Production deployment** | Reversible (rollback deployment) | ₹0 |
| Google Cloud Console OAuth URI update | **External credential config** | Reversible | ₹0 |
| DNS changes (only if using owned domain) | **DNS modification** | Reversible | ₹0 |

---

## 2. Recommended Routing & Cookie Topology (₹0)

`*.pages.dev` and `*.workers.dev` are **different eTLD+1 sites**. Do **not** assume `SameSite=Lax` cookies will be sent on cross-site `fetch()` requests.

| Option | Cookie Mode | Cost | Trade-off |
|---|---|---|---|
| **A. Separate `pages.dev` + `workers.dev` (zero-domain quick launch)** | `COOKIE_SAME_SITE=None` (requires `Secure`, enforced in production) + strict `CORS_ORIGINS` + CSRF `Origin`/`Referer` guard | **₹0** | Works immediately with no domain purchase. Third-party cookie blocking in strict browsers can affect web sessions; Chrome Extension & Ghost Mode (Bearer tokens) are unaffected. |
| **B. Pages Functions `/api/*` proxy (same-site on `pages.dev`)** | `COOKIE_SAME_SITE=Lax` | **₹0** | Best cookie compatibility without buying a domain; note Pages Functions requests draw from the shared 100k/day Workers Free quota. |
| **C. Custom domain already owned (DNS on Cloudflare Free)** | `COOKIE_SAME_SITE=Lax` (`ocryx.<domain>` + `api.ocryx.<domain>`) | **₹0** (only if domain already owned) | Ideal long-term topology; do **not** buy a new domain under the ₹0 budget. |

---

## 3. Exact Deployment Sequence (Execute Only After Approval)

### Step 1 — Local Preflight (Safe / Read-only)
```bash
node backend/scripts/check-production-readiness.mjs
npm run typecheck
npm test
npm run build
```

### Step 2 — Verify Cloudflare Auth (Read-only)
```bash
npx wrangler whoami
```

### Step 3 — Provision D1 Free & Apply Migration (Requires Approval)
See [cloudflare-setup.md](./cloudflare-setup.md) for full D1 create, migrate, verify, backup, and restore commands.

### Step 4 — Set Worker Secrets (Requires Approval)
See [production-secrets.md](./production-secrets.md) for the complete inventory and `wrangler secret put` commands.

### Step 5 — Deploy Worker API (Requires Approval)
```bash
cd backend
npx wrangler deploy
```

### Step 6 — Verify Worker Health (Read-only)
```bash
curl -sS https://ocryx-api.<your-subdomain>.workers.dev/api/health
```
Expected JSON includes `"status": "ok"`, `"runtime": "cloudflare-workers"`, `"historyStored": false`.

### Step 7 — Deploy Website on Cloudflare Pages Free (Requires Approval)
- **Root directory:** repository root
- **Build command:** `npm run build --workspace=website`
- **Build output directory:** `website/dist`
- **Environment variable:** `VITE_API_BASE_URL=https://ocryx-api.<your-subdomain>.workers.dev` (no trailing slash)

### Step 8 — Google Cloud Console OAuth Update (Requires Approval)
- Add Authorized JavaScript origin: `https://<project>.pages.dev`
- Add Authorized redirect URI: `https://ocryx-api.<your-subdomain>.workers.dev/api/auth/google/callback`
- Retain legacy redirect URIs until Phase 8 live verification succeeds.

### Step 9 — Client Configuration (Extension & Ghost Mode)
- **Chrome Extension (MV3):** Set Backend API URL in Options to the deployed HTTPS Worker URL (Bearer auth). Before publishing to Chrome Web Store, add the exact Worker HTTPS origin to `extension/public/manifest.json` `host_permissions`.
- **Ghost Mode Desktop (Electron):** Set `backendUrl` and `webAppUrl` in Settings (stored via Windows DPAPI `safeStorage`). `ocryx://` protocol and global shortcuts remain unchanged.
