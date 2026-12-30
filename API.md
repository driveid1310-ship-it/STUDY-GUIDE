# API Reference — STUDY GUIDE Backend

Base URL (local development): `http://localhost:8787`

All `/api/*` responses include `Cache-Control: no-store, no-cache, must-revalidate, private`.

## `GET /api/health`

Returns server status, no-history flag, and provider configuration summary (never returns API keys).

**Response `200 OK`:**
```json
{
  "status": "ok",
  "service": "study-guide-api",
  "version": "1.0.0",
  "defaultProvider": "gemini",
  "aiConfigured": true,
  "allowByok": true,
  "historyStored": false,
  "providers": [
    {
      "id": "gemini",
      "label": "Google Gemini",
      "configured": true,
      "defaultModel": "gemini-2.5-flash",
      "supportsImages": true
    }
  ]
}
```

## `GET /api/providers`

Lists supported AI providers, whether server-side credentials are configured, default model IDs, and image support.

## `GET /api/usage`

Optional header: `X-Client-Id: <alphanumeric id>`

Returns anonymous daily quota usage for the caller.

## `POST /api/solve`

Processes a single question (and/or image) through the selected mode and AI provider. Nothing is stored or logged.

**Headers:**
- `Content-Type: application/json`
- `X-Client-Id: <optional anonymous id>`
- `X-Provider-Api-Key: <optional BYOK key when ALLOW_BYOK=true>`

**Body:**
```json
{
  "mode": "mcq",
  "question": "Which organelle is known as the powerhouse of the cell?\nA. Ribosome\nB. Mitochondria\nC. Golgi apparatus\nD. Nucleus",
  "provider": "gemini",
  "model": "gemini-2.5-flash",
  "image": {
    "mimeType": "image/png",
    "data": "<base64 without data URI prefix>"
  }
}
```

Fields:
- `mode`: `"mcq" | "code" | "explanation" | "smart"` (default `"mcq"`)
- `question`: string (required unless `image` is provided)
- `image`: optional `{ mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: string }`
- `provider`: optional `"gemini" | "anthropic" | "openai"`
- `model`: optional override matching `/^[a-zA-Z0-9._:-]+$/`

**Response `200 OK`:**
```json
{
  "answer": "B. Mitochondria",
  "mode": "mcq",
  "provider": "gemini",
  "model": "gemini-2.5-flash",
  "accessMode": "owner-funded",
  "usage": {
    "inputTokens": 42,
    "outputTokens": 5
  },
  "quota": {
    "dailyUsed": 1,
    "dailyLimit": 200,
    "remaining": 199
  }
}
```

**Error Codes:**
- `400 VALIDATION_ERROR` — missing input, invalid mode, unsupported image MIME type, or oversized image.
- `401 PROVIDER_HTTP_ERROR` — invalid or rejected provider API key.
- `429 RATE_LIMIT_EXCEEDED` / `DAILY_QUOTA_EXCEEDED` — limit reached (`Retry-After` header included on burst limit).
- `502 PROVIDER_HTTP_ERROR` / `PROVIDER_NETWORK_ERROR` / `PROVIDER_EMPTY_RESPONSE` — upstream error.
- `503 PROVIDER_NOT_CONFIGURED` — no server API key and no BYOK key supplied.
- `504 PROVIDER_TIMEOUT` — AI provider exceeded `AI_REQUEST_TIMEOUT_MS`.
