# STUDY GUIDE — Real-World Validation Checklist

This document clearly separates **automated checks verified in CI / locally** from **manual checks requiring a real Chrome browser, Google Docs account, or live AI provider API keys**.

---

## 1. Automated & Static Privacy Verification (Verified)

- [x] **TypeScript strict checks:** `npm run typecheck` passes across `backend`, `extension`, `website`.
- [x] **Production builds:** `backend/dist`, `extension/dist`, `website/dist` build cleanly.
- [x] **Backend & Provider Adapter suite:** `npm run test:backend` passes (validation, 4 modes, image uploads, CORS, BYOK, rate limiting, daily quota, log redaction, auth errors `401`/`403`, rate limit `429`, outages `503`, malformed JSON `502`, empty responses `502`, network failure `502`, timeout `504`, client abort propagation `499`).
- [x] **Extension unit suite:** `npm run test:extension` passes (single `Ctrl+Shift+A` toggle, debounce, state transitions, late-response rejection, storage allowlist).
- [x] **Dependency audit:** `npm audit --audit-level=low` reports `0 vulnerabilities`.
- [x] **No persistent history grep:** 0 hits for `localStorage`, `sessionStorage`, `indexedDB`, `emergencyBacktick`, `Alt+Shift+S`, `Alt+Shift+E`, or `toggle-assistant` in `extension/src` and `backend/src`.
- [x] **Oxblood/Parchment palette audit:** 0 leftover dark-graphite/neon-mint hex tokens in `website/src`, `website/index.html`, or `website/public`.
- [x] **Live local website + backend QA:** All 8 routes (`/`, `/product`, `/features`, `/technology`, `/privacy`, `/about`, `/contact`, `/app`) verified with 0 console errors, 0 failed requests, 0 horizontal overflow across `1440×900`, `768×1024`, and `390×844`.

---

## 2. Chrome Extension Manual Verification (Requires Physical Chrome)

Load `STUDY-GUIDE/extension/dist` via `chrome://extensions` → **Developer mode** → **Load unpacked**.

- [ ] Verify popup renders cleanly, displays backend health indicator, and matches the oxblood badge when OFF.
- [ ] Open `chrome://extensions/shortcuts` and verify **only one** command is registered: `Toggle STUDY GUIDE ON/OFF` (`Ctrl+Shift+A`, or `Command+Shift+A` on macOS).
- [ ] *Conflict note:* Some Chrome builds assign `Ctrl+Shift+A` to **Tab Search**. If Chrome intercepts it, reassign the shortcut in `chrome://extensions/shortcuts` and verify toggling still works.
- [ ] Test **ON → OFF → ON** via keyboard shortcut:
  - [ ] Turning **OFF** closes the floating assistant immediately, cancels pending requests, clears prompt/answer/image state, sets toolbar badge to `OFF`, and syncs the popup switch to **OFF**.
  - [ ] Turning **ON** starts a completely fresh empty session (old questions, answers, and images do **not** reappear).
- [ ] Trigger a request, turn **OFF** mid-flight, and confirm no late response appears after reactivating.
- [ ] Restart the extension service worker (`chrome://extensions` → Service worker → inspect/stop, or reload) and confirm the ON/OFF badge and popup state re-hydrate accurately.
- [ ] Rapidly press `Ctrl+Shift+A` multiple times and verify 180 ms debounce prevents double-toggle flicker.
- [ ] Verify keyboard navigation (`Tab`, `Enter`, `Escape`) inside the popup and floating assistant.

---

## 3. Google Docs Manual Verification (Requires Google Docs Session)

Because Google Docs renders document text onto `<canvas>` tiles (`kix-canvas-tile-content`), standard DOM `window.getSelection()` cannot reliably read selected canvas text:

- [ ] Open a real Google Docs document (`https://docs.google.com/document/...`).
- [ ] Highlight a question and trigger STUDY GUIDE.
- [ ] Verify:
  - [ ] If the editor iframe exposes selection, it pre-fills the question (`source: 'google-docs-iframe'`).
  - [ ] If canvas blocks direct extraction, STUDY GUIDE **honestly** shows the manual fallback hint (`source: 'google-docs-canvas'`) instructing you to press `Ctrl+C` and paste.
- [ ] Verify no document text is stored after closing/clearing the session.

---

## 4. Live AI Provider Acceptance Matrix (Requires Real API Keys)

No real `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENAI_API_KEY` are present in this environment. When you add credentials to `.env`:

| Mode | Acceptance Criterion | Gemini | Anthropic | OpenAI |
| --- | --- | :---: | :---: | :---: |
| **MCQ Only** | Returns only option letter and answer text; no filler explanation | [ ] | [ ] | [ ] |
| **Code** | Generates, debugs, explains, and optimizes code in fenced blocks | [ ] | [ ] | [ ] |
| **Explanation** | Step-by-step reasoning, formulas, worked examples, final takeaway | [ ] | [ ] | [ ] |
| **Smart** | Classifies MCQ / Code / Calculation / Concept accurately | [ ] | [ ] | [ ] |
| **Image Upload** | Correctly interprets a PNG/JPEG/WebP diagram up to 4 MB | [ ] | [ ] | [ ] |
| **Invalid Key** | Returns HTTP `401` with clean error and never leaks key | [ ] | [ ] | [ ] |
| **Mid-Request Abort** | Client cancel / `Ctrl+Shift+A` OFF aborts upstream request | [ ] | [ ] | [ ] |
| **No-Store Privacy** | Response includes `Cache-Control: no-store, no-cache, must-revalidate, private` | [ ] | [ ] | [ ] |

Run the matrix on both **Chrome extension** and **`/app` web workspace**.
