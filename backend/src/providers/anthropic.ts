import type { ProviderRequest, ProviderResponse } from '../types.js';
import { type AIProviderAdapter, ProviderError, fetchWithTimeout, parseProviderJson } from './types.js';

interface AnthropicResponseJson {
  content?: Array<{ type?: string; text?: string }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
  error?: {
    type?: string;
    message?: string;
  };
}

export class AnthropicAdapter implements AIProviderAdapter {
  readonly id = 'anthropic' as const;
  readonly label = 'Anthropic Claude';
  readonly supportsImages = true;

  async generate(req: ProviderRequest): Promise<ProviderResponse> {
    const url = 'https://api.anthropic.com/v1/messages';

    const content: Array<Record<string, unknown>> = [];
    if (req.image) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: req.image.mimeType,
          data: req.image.data,
        },
      });
    }
    content.push({
      type: 'text',
      text: req.userPrompt,
    });

    const payload = {
      model: req.model,
      max_tokens: req.maxOutputTokens,
      system: req.systemPrompt,
      messages: [{ role: 'user', content }],
    };

    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': req.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(payload),
      },
      req.timeoutMs,
      this.id,
      req.signal
    );

    if (!res.ok) {
      let detail = `Anthropic API returned HTTP ${res.status}.`;
      try {
        const errJson = (await res.json()) as AnthropicResponseJson | null;
        if (errJson && typeof errJson === 'object' && typeof errJson.error?.type === 'string') {
          detail = `Anthropic API error (${res.status} / ${errJson.error.type}).`;
        }
      } catch {
        // ignore JSON parse failure
      }
      const statusCode = res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502;
      throw new ProviderError(this.id, 'PROVIDER_HTTP_ERROR', detail, statusCode);
    }

    const data = await parseProviderJson<AnthropicResponseJson | null>(res, this.id);
    if (!data || typeof data !== 'object' || (data.content !== undefined && !Array.isArray(data.content))) {
      throw new ProviderError(
        this.id,
        'PROVIDER_MALFORMED_RESPONSE',
        'Received a malformed response payload from anthropic.',
        502
      );
    }

    const text = data.content
      ?.filter((block) => block && typeof block === 'object' && block.type === 'text')
      .map((block) => (typeof block.text === 'string' ? block.text : ''))
      .join('')
      .trim();

    if (!text) {
      throw new ProviderError(
        this.id,
        'PROVIDER_EMPTY_RESPONSE',
        'Anthropic returned an empty response.',
        502
      );
    }

    return {
      answer: text,
      provider: this.id,
      model: req.model,
      usage: {
        inputTokens: data.usage?.input_tokens,
        outputTokens: data.usage?.output_tokens,
      },
    };
  }
}
