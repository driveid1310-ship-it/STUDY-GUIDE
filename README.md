# OCRYX

[![CI](https://github.com/driveid1310-ship-it/STUDY-GUIDE/actions/workflows/ci.yml/badge.svg)](https://github.com/driveid1310-ship-it/STUDY-GUIDE/actions/workflows/ci.yml)

**Your Intelligent AI Study Companion.**

OCRYX is an AI-only Chrome Manifest V3 extension paired with a secure Node.js/TypeScript backend and a complete web product (`/` public site + `/app` live AI workspace). Built for NEET students, college learners, programmers, and general learners.

## Key Features

- **Four AI response modes**
  - **MCQ Only (default):** Returns only the correct option and answer text (e.g., `B. Mitochondria`), flags ambiguous questions, and avoids fabricating answers.
  - **Code:** Generate, explain, debug, fix, and optimize code across Python, C, C++, Java, JavaScript, TypeScript, HTML, CSS, SQL, and more with syntax-highlighted copyable blocks.
  - **Explanation:** Step-by-step solutions, formulas, reasoning, examples, and beginner-friendly summaries.
  - **Smart:** Automatically classifies the input (MCQ, Programming, Mathematics, Science, General Academic, Concept Explanation) and formats the response appropriately.
- **No answer-key features:** Every question is solved solely by a configured AI provider.
- **No-history privacy architecture:** Zero chat history, question history, answer history, or persistent image storage.
- **Chrome MV3 Extension:** Popup, draggable/resizable Shadow-DOM floating assistant, clipboard paste, image upload, right-click context menu, keyboard shortcuts, and backend health status.
- **Google Docs aware:** Detects Google Docs' canvas editor architecture honestly and provides a copy/paste fallback when direct DOM selection extraction is unavailable.
- **Unified ON/OFF Keyboard Toggle (`Ctrl+Shift+A`):** The single global shortcut (`Command+Shift+A` on macOS, customizable at `chrome://extensions/shortcuts`) synchronized with the popup ON/OFF switch. Turning **OFF** closes the floating assistant, aborts pending requests, clears temporary questions/answers/images, and marks the popup OFF. Turning **ON** starts a completely fresh empty session. *(Note: some Chrome builds map `Ctrl+Shift+A` to Tab Search; reassign in `chrome://extensions/shortcuts` if needed.)*
- **Multi-provider backend:** Supports Google Gemini, Anthropic Claude, and OpenAI in both owner-funded (server API key) and optional BYOK modes.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Chrome Extension | Manifest V3, React 19, TypeScript, Vite, esbuild, Shadow DOM |
| Backend API | Node.js 22, TypeScript, Express 5, Zod, Helmet |
| AI Providers | Google Gemini REST API, Anthropic Messages API, OpenAI Chat Completions API |
| Student Website | React 19, TypeScript, Vite (public routes + `/app` live workspace, Vercel-ready) |
| Testing & CI | Vitest, Supertest, GitHub Actions |

## Project Structure

```text
STUDY-GUIDE/
├── .github/workflows/ci.yml  # GitHub Actions CI (typecheck, test, build, audit)
├── backend/                  # Node.js + TypeScript + Express AI API
├── extension/                # Chrome Manifest V3 Extension (React + TypeScript + Vite)
├── website/                  # Optional student website (React + TypeScript + Vite)
├── .env.example              # Safe environment variable template
└── *.md                      # Architecture, Privacy, Security, API, Setup, Deployment
```

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure backend environment:**
   ```bash
   cp .env.example .env
   # Add at least one AI provider key: GEMINI_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY
   ```
3. **Typecheck, test, and build:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
4. **Start the backend:**
   ```bash
   npm run start --workspace=backend
   ```
5. **Load the Chrome extension:**
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked** and select `STUDY-GUIDE/extension/dist`

## Testing

```bash
npm run typecheck     # TypeScript strict check across all 3 workspaces
npm test              # Backend (Vitest + Supertest) & Extension (Vitest) test suites
npm run build         # Production builds for backend, extension, and website
```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, data flow, and MV3 architecture
- [PRIVACY.md](./PRIVACY.md) — No-history guarantee, logging policy, and provider retention notes
- [SECURITY.md](./SECURITY.md) — CSP, XSS prevention, BYOK trade-offs, and production checklist
- [API.md](./API.md) — Backend endpoints, request/response schemas, and error codes
- [SETUP.md](./SETUP.md) — Detailed local setup and Chrome extension loading instructions
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Active production path (**Vercel + Render**), extension packaging, and Docker setup
- [Vercel + Render Production Guide](./docs/infrastructure/vercel-render-production.md) — Active architecture, cookie configuration, SQLite persistence, and release blockers
- [Cloudflare Architecture (Optional Future Path)](./docs/infrastructure/cloudflare-architecture.md) — Preserved Phase 6/7 Cloudflare Pages + Workers + D1 option
- [Cloudflare Migration Runbook (Optional)](./docs/infrastructure/cloudflare-migration.md) — Optional future migration, D1 setup, and SQLite export/import
- [Free-Tier Audit](./docs/infrastructure/free-tier-audit.md) — Verified Cloudflare Free limits and ₹0 compliance
- [Rollback Procedure](./docs/infrastructure/rollback.md) — Safe rollback reference
- [CHANGELOG.md](./CHANGELOG.md) — Version history
