# Architecture — STUDY GUIDE

## High-Level Flow

```
Chrome Extension (Popup / Floating Assistant)
       |
       v  HTTPS POST /api/solve  (Cache-Control: no-store)
Study Guide Backend API (Node.js + Express + TypeScript)
       |
       v  Helmet + Strict CORS + Zod Validation + Rate Limiter
Mode Router (mcq | code | explanation | smart)
       |
       v  Unified AIProviderAdapter Interface
AI Provider Adapter (Gemini | Anthropic | OpenAI)
       |
       v  Structured JSON Response (in-memory only, not logged)
Chrome Extension
```

## Components

### 1. Chrome Extension (`extension/`)
- **Manifest V3** (`public/manifest.json`) with minimal permissions: `storage`, `activeTab`, `contextMenus`.
- **Background Service Worker** (`src/background/service-worker.ts`):
  - Routes solve requests to the backend with `AbortController` cancellation.
  - Handles `chrome.commands` (`toggle-assistant` = `Alt+Shift+S`, `emergency-close` = `Alt+Shift+E`).
  - Registers the `"Ask STUDY GUIDE"` context menu for selected text.
  - Broadcasts `EMERGENCY_CLOSE` to active tabs and sets `sessionActive: false`.
- **Content Script** (`src/content/`):
  - Bundled as a self-contained IIFE (`dist/content.js`) so MV3 never encounters ES-module chunk errors.
  - Renders the floating assistant inside a Shadow DOM (`#study-guide-floating-host`) to isolate styles.
  - `selection.ts` tries standard DOM selection, active `<input>`/`<textarea>` selection, then checks for Google Docs (`docs.google.com/document/*`). When canvas isolation prevents selection extraction, it returns a clear manual/clipboard fallback hint.
  - Bare backtick (`` ` ``) emergency close listens in capture phase and skips any editable target (`input`, `textarea`, `select`, `contenteditable`, Google Docs editor containers).
- **Popup & Options Pages** (`src/popup/`, `src/options/`):
  - Built with React 19 + TypeScript + Vite.
  - Preferences-only storage wrapper (`src/shared/storage.ts`) enforces a strict key allowlist (`STORAGE_ALLOWLIST`). Questions, answers, and images are strictly transient React state.
  - Safe response renderer (`src/shared/markdown.ts`) parses fenced code blocks and tokenizes syntax without ever using `innerHTML` or `dangerouslySetInnerHTML`.

### 2. Backend API (`backend/`)
- **Express 5 + TypeScript** with `helmet` security headers, strict CORS, and `Cache-Control: no-store`.
- **Validation** (`src/middleware/validate.ts`): Zod schema checks mode, question length, image MIME type (`image/png`, `image/jpeg`, `image/webp`, `image/gif`), and base64 byte size.
- **Rate Limiter & Daily Quota** (`src/middleware/rateLimit.ts`): In-memory burst window + daily quota keyed by SHA-256 hash of `X-Client-Id` (or IP). Stores only integer counters.
- **Provider Adapters** (`src/providers/`):
  - `GeminiAdapter`: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` (`x-goog-api-key` header).
  - `AnthropicAdapter`: `POST https://api.anthropic.com/v1/messages` (`x-api-key`, `anthropic-version: 2023-06-01`).
  - `OpenAIAdapter`: `POST https://api.openai.com/v1/chat/completions` (`Authorization: Bearer`).
- **Privacy-Safe Logger** (`src/logger.ts`): Redacts any content or secret keys (`question`, `answer`, `prompt`, `image`, `apiKey`, `authorization`, etc.) before printing structured JSON logs.

### 3. Optional Student Website (`website/`)
- Lightweight Vite + React informational site documenting features, architecture, privacy, and extension loading instructions. No fake testimonials or invented metrics.
