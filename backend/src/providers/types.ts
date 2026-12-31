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

/**
 * Safely parses a JSON response body from an upstream AI provider.
 * Converts invalid/non-JSON payloads into a clean 502 PROVIDER_MALFORMED_RESPONSE
 * instead of letting SyntaxError masquerade as a client 400 INVALID_JSON error.
 */
export async function parseProviderJson<T>(res: Response, provider: ProviderId): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    throw new ProviderError(
      provider,
      'PROVIDER_MALFORMED_RESPONSE',
      `Received an invalid JSON response from ${provider}.`,
      502
    );
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  provider: ProviderId,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new ProviderError(
        provider,
        'CLIENT_ABORTED',
        `Request to ${provider} was cancelled by the client.`,
        499
      );
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (externalSignal?.aborted && !timedOut) {
        throw new ProviderError(
          provider,
          'CLIENT_ABORTED',
          `Request to ${provider} was cancelled by the client.`,
          499
        );
      }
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
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
