import type { ProviderId, ProviderRequest, ProviderResponse } from '../types.js';

export class ProviderError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly provider: ProviderId;

  constructor(provider: ProviderId, code: string, message: string, statusCode = 502) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface AIProviderAdapter {
  readonly id: ProviderId;
  readonly label: string;
  readonly supportsImages: boolean;
  generate(req: ProviderRequest): Promise<ProviderResponse>;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  provider: ProviderId
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ProviderError(
        provider,
        'PROVIDER_TIMEOUT',
        `Request to ${provider} timed out after ${timeoutMs}ms.`,
        504
      );
    }
    throw new ProviderError(
      provider,
      'PROVIDER_NETWORK_ERROR',
      `Failed to reach ${provider} API. Please verify network connectivity.`,
      502
    );
  } finally {
    clearTimeout(timer);
  }
}
