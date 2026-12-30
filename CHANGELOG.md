# Changelog

All notable changes to **STUDY GUIDE** will be documented in this file.

## [1.1.0] — Phase 2: Unified `Ctrl+Shift+A` Toggle & Security Audit

### Added
- Centralized `SessionStateManager` (`extension/src/shared/session.ts`) as the single source of truth for `enabled` state and monotonic `sessionVersion` across popup, service worker, and content scripts.
- Primary `Ctrl+Shift+A` (`Command+Shift+A` on macOS) toggle command in `manifest.json` with duplicate-event debouncing, service-worker restart hydration, and late-response rejection.
- Visible synchronized **ON / OFF** toggle button in the extension popup and `OFF` action badge.
- Expanded Vitest suite covering ON → OFF → ON transitions, debouncing, service-worker restarts, and late-response discarding.

### Security
- Upgraded `zod` (`^4.6.7`) and `vitest` (`^5.1.2`) to resolve all 4 reported `npm audit` findings (`0 vulnerabilities`).

## [1.0.0] — Initial Complete Build

### Added
- Monorepo foundation (`backend/`, `extension/`, `website/`) with TypeScript strict mode.
- **Backend API (`@study-guide/backend`):**
  - Express 5 server with `helmet`, strict CORS, `Cache-Control: no-store`, and Zod validation.
  - Four AI response mode prompts: `mcq` (default), `code`, `explanation`, `smart`.
  - Official REST adapters for Google Gemini, Anthropic Claude, and OpenAI with timeouts and safe errors.
  - Owner-funded and optional BYOK (`X-Provider-Api-Key`) support.
  - Non-content rate limiting, daily quotas, and privacy-safe redacted logger.
  - Vitest unit & integration test suite.
- **Chrome MV3 Extension (`@study-guide/extension`):**
  - Minimal-permission Manifest V3 (`storage`, `activeTab`, `contextMenus`).
  - Popup UI with mode switching, paste, image upload/preview/remove, loading/error states, copy buttons, and backend connectivity badge.
  - Draggable, resizable Shadow-DOM floating assistant with minimize/close and Google Docs canvas detection + manual fallback.
  - Emergency close via global Chrome shortcut (`Alt+Shift+E`) and bare backtick (`` ` ``) outside editable inputs.
  - Settings page with backend health check, provider selector, optional BYOK key with trade-off warning, shortcut docs, and privacy summary.
  - Strict preference allowlist ensuring zero question/answer/image history.
  - Pure-Node generated brand PNG icons (16, 32, 48, 128).
  - Vitest unit tests.
- **Optional Student Website (`@study-guide/website`):**
  - Clean multi-view site covering Home, Features, How it works, Privacy, and Setup & Usage (no fake claims or testimonials).
- Complete documentation: `README.md`, `ARCHITECTURE.md`, `PRIVACY.md`, `SECURITY.md`, `API.md`, `SETUP.md`, `DEPLOYMENT.md`, `.env.example`.
