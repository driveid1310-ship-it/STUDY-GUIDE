# Privacy Policy & No-History Architecture — STUDY GUIDE

## Zero-History Guarantee (Study Guide Layer)

STUDY GUIDE does **not** maintain:
- Chat history
- Question history
- Answer history
- Search history
- Previous-session question records
- Persistent uploaded-image storage

## What Is Stored

| Location | Data Stored | Purpose |
| --- | --- | --- |
| `chrome.storage.local` | `mode`, `backendUrl`, `provider`, `emergencyBacktickEnabled`, `sessionActive`, random `clientId`, optional `byokKey` | User preferences & anonymous rate limiting |
| Backend memory (ephemeral) | SHA-256 hashed client key + integer burst/daily request counters | Rate limiting and daily quotas |

`src/shared/storage.ts` enforces a strict `STORAGE_ALLOWLIST` so question text, AI responses, and image payloads cannot be saved to browser storage.

## What Is Transmitted

When you submit a question:
1. The extension sends your `mode`, `question`, optional `image` (base64), and preferred `provider` over HTTP(S) to your configured Study Guide backend (`POST /api/solve`).
2. The backend forwards the prompt (and optional image) to the selected AI provider (`gemini`, `anthropic`, or `openai`).
3. Responses are returned with `Cache-Control: no-store, no-cache, must-revalidate, private`.
4. Only the selected question and optional attached image are transmitted — never complete web pages or full documents.

## Backend Logging

The backend logger (`backend/src/logger.ts`) logs **only** non-content metadata:
- Timestamp, event name, mode, provider, model, access mode (`owner-funded` or `byok`)
- Hashed client ID, `hasImage` boolean, `questionLength` integer, latency in ms, and token counts

Question text, answers, image bytes, and API keys are explicitly redacted.

## Third-Party AI Provider Retention

> **Important:** STUDY GUIDE cannot guarantee zero data retention at the third-party AI provider level. Requests transmitted to **Google Gemini**, **Anthropic Claude**, or **OpenAI** are processed under each provider's own API terms, privacy policy, and retention configuration. Review your chosen provider's current API data-handling policy before sending sensitive information.

## Unified ON/OFF Toggle & Session Clearing

Pressing `Ctrl+Shift+A` (global Chrome command) or clicking the popup **ON/OFF** toggle:
1. Updates the centralized `SessionStateManager` (`enabled: false`, increments `sessionVersion`).
2. Immediately removes the floating assistant UI from web pages.
3. Aborts pending in-flight requests and discards any late response from an earlier `sessionVersion`.
4. Clears temporary questions, answers, and attached image references from memory.
5. Updates the popup status and action badge to `OFF`.
6. Pressing `Ctrl+Shift+A` or toggling **ON** again starts a completely fresh empty session — never restoring previous questions or answers.

Disabling Study Guide turns off its active functionality; it does not uninstall the extension and does not claim to hide AI usage from screen-sharing participants or exam monitoring systems.
