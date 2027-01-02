# OCRYX — Cloudflare Free-Tier Audit (Budget: Strictly ₹0)

**Verified:** January 2027 against official Cloudflare developer documentation (`developers.cloudflare.com`).  
**Hard constraint:** Total permitted infrastructure spend is **₹0**. No paid plans, add-ons, paid domains, or automatic overage billing.

---

## 1. Service-by-Service Audit

| Service | Plan | Free Limits | Credit Card Required? | Automatic Billing / Overages? | Verdict |
|---|---|---|---|---|---|
| **Cloudflare Pages** | Free | Unlimited bandwidth, unlimited static asset requests, 500 builds/month, 1 concurrent build, 20 min build timeout, 20,000 files/site, 25 MiB/file | **No** | **No** (hard caps on builds; static traffic is unlimited) | **PASS — ₹0** |
| **Cloudflare Workers** | Free | 100,000 requests/day (shared across account, resets 00:00 UTC), 10 ms CPU time/invocation (I/O wait excluded), 128 MB memory/isolate, 50 subrequests/request (1,000 to CF services), 64 MiB script size | **No** | **No** (hard stop / error returned on quota exhaustion) | **PASS — ₹0** |
| **Cloudflare D1** | Free (included with Workers Free) | 5 GB total account storage, up to 10 databases, 500 MB max per database, 5M rows read/day, 100k rows written/day, 1,000 queries/invocation, 7-day Time Travel recovery | **No** | **No** (queries fail with error until 00:00 UTC reset) | **PASS — ₹0** |
| **Workers Cron Triggers** | Free | Free within Workers Free plan (used here once every 6 hours to prune expired sessions) | **No** | **No** | **PASS — ₹0** |
| **Cloudflare DNS & HTTPS** | Free | Free DNS hosting + Universal SSL (TLS 1.3) for any zone; `*.pages.dev` and `*.workers.dev` include free HTTPS automatically without buying a domain | **No** | **No** | **PASS — ₹0** |
| **R2 / Durable Objects / KV** | *Not used* | Intentionally excluded to avoid optional card verification or complexity | N/A | N/A | **Excluded** |

---

## 2. Billing & Safety Verification

- **No credit card required** for Cloudflare account creation, Pages Free, Workers Free, or D1 Free.
- **No automatic upgrade** from Free to Workers Paid ($5/month). Upgrading requires an explicit manual action by the account owner.
- **Hard cap behavior:** When daily quotas are hit (100k Worker requests/day, 5M D1 rows read/day, 100k D1 rows written/day), Cloudflare returns an error until 00:00 UTC instead of billing.
- **Custom domain:** Optional and **not** required for ₹0 deployment. `*.pages.dev` and `*.workers.dev` subdomains are free.

---

## 3. Known Free-Tier Limitations & Mitigations

1. **10 ms CPU time per Worker invocation**  
   - *Impact:* Wait time on `fetch()` calls to Gemini, OpenAI, Anthropic, Google OAuth, and D1 does **not** count toward CPU time. Web Crypto AES-256-GCM and JSON parsing of small requests take <1 ms.  
   - *Mitigation:* Keep the Worker entry point zero-framework (no Express/Helmet overhead) and pure Web Standards (`crypto.subtle`).

2. **Large base64 image payloads**  
   - *Impact:* Very large (4 MB) images consume isolate memory (128 MB cap) during JSON parsing and base64 validation.  
   - *Mitigation:* `MAX_IMAGE_BYTES` remains enforced at 4 MiB; monitor real CPU/memory usage after authorized deployment (Phase 8).

3. **Per-isolate rate limiting**  
   - *Impact:* `WorkerUsageLimiter` stores anonymous counters in isolate memory (not globally shared across Cloudflare edge PoPs).  
   - *Mitigation:* Avoids introducing Durable Objects or paid KV. Cloudflare's built-in DDoS/WAF protection remains active in front of the Worker.

4. **Cross-site cookies between `*.pages.dev` and `*.workers.dev`**  
   - *Impact:* `*.pages.dev` and `*.workers.dev` are different eTLD+1 sites, so default `SameSite=Lax` cookies are not sent on cross-site `fetch()` requests.  
   - *Mitigation:* Documented in `cloudflare-architecture.md`: use same-site routing (free custom domain if already owned, or Pages Functions proxy to the Worker) OR explicitly opt into `COOKIE_SAME_SITE=None` (with `Secure` and strict CSRF `Origin` checks).

5. **Zero-history compliance & storage math**  
   - OCRYX stores **only** `users`, `sessions`, and `user_api_keys` (zero prompt/answer/image history).  
   - Even 100,000 users × ~1 KB = ~100 MB, well under D1 Free's 500 MB per-database limit.

---

## 4. Official References

- Workers Limits: `https://developers.cloudflare.com/workers/platform/limits/`
- Workers Pricing (Free plan): `https://developers.cloudflare.com/workers/platform/pricing/`
- D1 Limits & Pricing: `https://developers.cloudflare.com/d1/platform/limits/` and `https://developers.cloudflare.com/d1/platform/pricing/`
- Pages Limits: `https://developers.cloudflare.com/pages/platform/limits/`
