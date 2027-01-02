import type { ProviderRequest, ProviderResponse } from '../types.js';
import { type AIProviderAdapter, ProviderError, fetchWithTimeout, parseProviderJson } from './types.js';

interface OpenAIResponseJson {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
  error?: {
    type?: string;
    code?: string;
  };
}

export class OpenAIAdapter implements AIProviderAdapter {
  readonly id = 'openai' as const;
  readonly label = 'OpenAI';
  readonly supportsImages = true;

  async generate(req: ProviderRequest): Promise<ProviderResponse> {
    const url = 'https://api.openai.com/v1/chat/completions';

    const userContent: Array<Record<string, unknown>> = [
      { type: 'text', text: req.userPrompt },
    ];
    if (req.image) {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${req.image.mimeType};base64,${req.image.data}`,
        },
      });
    }

    const payload = {
      model: req.model,
      max_tokens: req.maxOutputTokens,
      temperature: 0.2,
      messages: [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: req.image ? userContent : req.userPrompt },
      ],
    };

    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${req.apiKey}`,
        },
        body: JSON.stringify(payload),
      },
      req.timeoutMs,
      this.id,
      req.signal
    );

    if (!res.ok) {
      let detail = `OpenAI API returned HTTP ${res.status}.`;
      try {
        const errJson = (await res.json()) as OpenAIResponseJson | null;
        if (
          errJson &&
          typeof errJson === 'object' &&
          (typeof errJson.error?.code === 'string' || typeof errJson.error?.type === 'string')
        ) {
          detail = `OpenAI API error (${res.status} / ${errJson.error.code ?? errJson.error.type}).`;
        }
      } catch {
        // ignore JSON parse failure
      }
      const statusCode = res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502;
      throw new ProviderError(this.id, 'PROVIDER_HTTP_ERROR', detail, statusCode);
    }

    const data = await parseProviderJson<OpenAIResponseJson | null>(res, this.id);
    if (!data || typeof data !== 'object' || (data.choices !== undefined && !Array.isArray(data.choices))) {
      throw new ProviderError(
        this.id,
        'PROVIDER_MALFORMED_RESPONSE',
        'Received a malformed response payload from openai.',
        502
      );
    }

    const rawContent = data.choices?.[0]?.message?.content;
    if (rawContent !== undefined && rawContent !== null && typeof rawContent !== 'string') {
      throw new ProviderError(
        this.id,
        'PROVIDER_MALFORMED_RESPONSE',
        'Received malformed message content from openai.',
        502
      );
    }

    const text = rawContent?.trim();

    if (!text) {
      throw new ProviderError(
        this.id,
        'PROVIDER_EMPTY_RESPONSE',
        'OpenAI returned an empty response.',
        502
      );
    }

    return {
      answer: text,
      provider: this.id,
      model: req.model,
      usage: {
        inputTokens: data.usage?.prompt_tokens,
        outputTokens: data.usage?.completion_tokens,
      },
    };
  }
}
