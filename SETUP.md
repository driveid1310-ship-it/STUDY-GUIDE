# Setup Guide — STUDY GUIDE

## Prerequisites

- **Node.js** `>= 20.0.0` (tested on Node `v22.17.0`)
- **npm** `>= 10`
- **Google Chrome** (or Chromium-based browser supporting Manifest V3)

## 1. Install Dependencies

```bash
cd STUDY-GUIDE
npm install
```

## 2. Configure the Backend

```bash
cp .env.example .env
```

Edit `.env` and set at least one provider API key:
- `GEMINI_API_KEY` (Google AI Studio / Gemini API)
- `ANTHROPIC_API_KEY` (Anthropic Console)
- `OPENAI_API_KEY` (OpenAI Platform)

Default model IDs (`GEMINI_MODEL`, `ANTHROPIC_MODEL`, `OPENAI_MODEL`) are configurable via `.env`. Check each provider's official documentation to confirm the active model IDs available on your account.

## 3. Run the Backend

Development (auto-reload):
```bash
npm run dev:backend
```

Production build & start:
```bash
npm run build:backend
npm run start --workspace=backend
```

Verify health:
```bash
curl http://localhost:8787/api/health
```

## 4. Build & Load the Chrome Extension

```bash
npm run build:extension
```

1. Open Chrome and navigate to `chrome://extensions`.
2. Toggle **Developer mode** ON (top right).
3. Click **Load unpacked**.
4. Select `STUDY-GUIDE/extension/dist`.
5. Pin **STUDY GUIDE** to your toolbar.

## 5. Run the Optional Student Website

```bash
npm run dev:website
```

Or build static assets:
```bash
npm run build:website
# output: STUDY-GUIDE/website/dist
```

## 6. Run Tests & Typechecks

```bash
npm run typecheck
npm test
```

## Keyboard Shortcuts

- **Toggle Study Guide ON/OFF (single primary shortcut):** `Ctrl+Shift+A` (`Command+Shift+A` on macOS)
  - ON → OFF: closes floating assistant, cancels pending requests, clears temporary data, sets popup to OFF.
  - OFF → ON: starts a fresh empty session (never restores old questions/answers).
  - *Chrome conflict note:* Some Chrome builds assign `Ctrl+Shift+A` to Tab Search. If Chrome intercepts it, reassign it at `chrome://extensions/shortcuts`.
- **Show / hide floating assistant (when ON):** `Alt+Shift+S`
- **Optional in-page deactivation outside text inputs:** `` ` `` (backtick)
- **Browser page restrictions:** Chrome extensions cannot inject shortcuts or floating UI into restricted pages such as `chrome://`, `chrome-extension://`, or the Chrome Web Store.

## Live AI Provider Verification Procedure

Once you add real credentials to `.env`:
1. Start the backend (`npm run start --workspace=backend`) and confirm `GET /api/health` shows `"configured": true` for your provider.
2. In the extension popup, test each of the 4 modes (**MCQ Only**, **Code**, **Explanation**, **Smart**).
3. Test an image upload (PNG/JPEG/WebP/GIF).
4. Verify invalid key handling returns `401` safely without leaking keys.
5. Verify turning **OFF** (`Ctrl+Shift+A`) mid-request aborts/discards the response and leaves an empty session on **ON**.
