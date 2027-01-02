import type { ProviderRequest, ProviderResponse } from '../types.js';
import { type AIProviderAdapter, ProviderError, fetchWithTimeout, parseProviderJson } from './types.js';

interface GeminiResponseJson {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
  error?: {
    message?: string;
    status?: string;
  };
}

export class GeminiAdapter implements AIProviderAdapter {
  readonly id = 'gemini' as const;
  readonly label = 'Google Gemini';
  readonly supportsImages = true;

  async generate(req: ProviderRequest): Promise<ProviderResponse> {
    const encodedModel = encodeURIComponent(req.model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`;

    const parts: Array<Record<string, unknown>> = [{ text: req.userPrompt }];
    if (req.image) {
      parts.push({
        inline_data: {
          mime_type: req.image.mimeType,
          data: req.image.data,
        },
      });
    }

    const payload = {
      systemInstruction: {
        parts: [{ text: req.systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      generationConfig: {
        maxOutputTokens: req.maxOutputTokens,
        temperature: 0.2,
      },
    };

    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': req.apiKey,
        },
        body: JSON.stringify(payload),
      },
      req.timeoutMs,
      this.id,
      req.signal
    );

    if (!res.ok) {
      let detail = `Gemini API returned HTTP ${res.status}.`;
      try {
        const errJson = (await res.json()) as GeminiResponseJson | null;
        if (errJson && typeof errJson === 'object' && typeof errJson.error?.status === 'string') {
          detail = `Gemini API error (${res.status} / ${errJson.error.status}).`;
        }
      } catch {
        // ignore JSON parse failure on error body
      }
      const statusCode = res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502;
      throw new ProviderError(this.id, 'PROVIDER_HTTP_ERROR', detail, statusCode);
    }

    const data = await parseProviderJson<GeminiResponseJson | null>(res, this.id);
    if (!data || typeof data !== 'object' || (data.candidates !== undefined && !Array.isArray(data.candidates))) {
      throw new ProviderError(
        this.id,
        'PROVIDER_MALFORMED_RESPONSE',
        'Received a malformed response payload from gemini.',
        502
      );
    }

    const firstCandidate = data.candidates?.[0];
    const candidateParts = firstCandidate?.content?.parts;
    if (candidateParts !== undefined && !Array.isArray(candidateParts)) {
      throw new ProviderError(
        this.id,
        'PROVIDER_MALFORMED_RESPONSE',
        'Received malformed content parts from gemini.',
        502
      );
    }

    const text = candidateParts
      ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .join('')
      .trim();

    if (!text) {
      const reason = data.candidates?.[0]?.finishReason;
      throw new ProviderError(
        this.id,
        'PROVIDER_EMPTY_RESPONSE',
        reason
          ? `Gemini returned no text output (finishReason: ${reason}).`
          : 'Gemini returned an empty response.',
        502
      );
    }

    return {
      answer: text,
      provider: this.id,
      model: req.model,
      usage: {
        inputTokens: data.usageMetadata?.promptTokenCount,
        outputTokens: data.usageMetadata?.candidatesTokenCount,
      },
    };
  }
}
