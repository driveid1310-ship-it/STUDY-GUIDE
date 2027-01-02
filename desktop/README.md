# OCRYX Ghost Mode — Windows Desktop Companion

A compact (`320 × 420` default), frameless floating Windows desktop companion for **OCRYX**, built with **Electron + TypeScript + React + Vite**.

## Why Electron (vs. Tauri)

- Tauri requires Rust (`rustc`/`cargo`) and native MSVC/WebView2 build tools, which were not installed in the build environment.
- Electron integrates directly with the existing Node/TypeScript/React/Vite monorepo while supporting Windows 10/11 frameless floating windows, `alwaysOnTop`, global shortcuts, system tray hiding, multi-monitor bounds clamping, opacity control, DPAPI-encrypted session storage (`safeStorage`), and optional Windows startup launch (`openAtLogin`).

## Visual Identity & Brand

Reuses OCRYX's exact Blood Red × Obsidian Black palette (`#090909`, `#151515`, `#42121B`, `#780014`, `#B00020`, `#D7263D`, `#F2EEEE`) and the centralized **O-shaped skull SVG logo** from PR #17 (`desktop/src/components/BrandMark.tsx`, `desktop/assets/icon.ico`, `icon.png`, `tray.png`).

## Features

- **Compact floating window:** `320 × 420` px default (min `280 × 320`, max `720 × 860`), frameless, draggable header, resizable, remembers last position & dimensions safely across multiple monitors.
- **Ghost Mode controls:** Show/Hide to system tray, Always-on-Top toggle, customizable global shortcuts (`Ctrl+Shift+G` toggle, `Ctrl+Shift+F` focus input), opacity slider (`55%–100%`), optional Launch on Windows Startup (off by default).
- **AI assistant:** All four OCRYX modes (**Smart**, **Explanation**, **MCQ**, **Code**), active-session-only conversation history (never saved to disk), `Enter` to send / `Shift+Enter` for newline, copy response, cancel on clear, and honest offline/expired-session error states.
- **Shared OCRYX backend & accounts:** Connects directly to `POST /api/solve`, `GET /api/auth/me`, `GET /api/settings`, and `POST /api/auth/logout`. Supports **Google Gemini**, **OpenAI**, and **Anthropic Claude** via the user's encrypted backend account vault — **no second API-key storage system**.
- **Protocol launch:** Registers `ocryx://ghost` (single-instance) so browsers or the Chrome extension can focus/launch Ghost Mode without running an insecure local HTTP server.

## Security Model

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Opaque session tokens are encrypted at rest with Electron `safeStorage` (Windows DPAPI).
- Raw AI provider API keys are **never** stored on the desktop client or logged.
- Only `http:` / `https:` URLs are permitted for external links and backend URLs.

## Screen-Sharing Compatibility Report

Ghost Mode runs as a **standard separate native Windows window**. It does **not** alter, hook, or bypass screen-sharing, capture, monitoring, or proctoring software. It is **not** universally invisible or undetectable.

| Platform | Sharing a Selected Window / Browser Tab | Sharing Full Display / Entire Screen |
| :--- | :--- | :--- |
| **Google Meet** | Ghost Mode is excluded because only the chosen app window/tab is captured. | Ghost Mode **may appear** in the shared stream. |
| **Zoom** | Ghost Mode is excluded when sharing a single application window. | Ghost Mode **may appear** in the shared stream. |
| **Discord** | Ghost Mode is excluded when streaming a single application window. | Ghost Mode **may appear** in the shared stream. |

> Live OS-level screen-share verification across Google Meet, Zoom, and Discord requires an interactive Windows desktop session with those clients installed and was **not** automated in this build.

## Reproducible Build Instructions (Windows 10/11)

```powershell
cd desktop
npm install
npm run typecheck
npm run build
npm start        # Launch the floating Ghost Mode window
npm run dist:win # Package NSIS Windows installer into desktop/release/
```

## Configuration

Open the compact gear icon inside Ghost Mode to configure:
- **Backend URL** (default: `http://localhost:8787`)
- **Web App URL** (default: `http://localhost:5173`, opens `/settings` for Google sign-in & API-key vault management)
- **Active Provider** (`Google Gemini`, `OpenAI`, `Anthropic Claude`)
- **Window & Shortcut controls** (Always on Top, Opacity, Toggle Shortcut, Focus Shortcut, Launch on Windows Startup)
