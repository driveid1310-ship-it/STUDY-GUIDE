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

## Emergency Close

Pressing `Alt+Shift+E` (global Chrome command) or `` ` `` (in-page outside text inputs):
1. Immediately hides and removes the floating assistant UI.
2. Closes the popup session (when triggered from the popup).
3. Aborts pending in-flight requests.
4. Clears temporary question, answer, and image data from memory.
5. Sets `sessionActive: false`, requiring explicit user reactivation.

Emergency Close does not uninstall the extension and does not claim to hide AI usage from screen-sharing participants or exam monitoring systems.
