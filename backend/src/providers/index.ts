import type { AppConfig } from '../config.js';
import type { ProviderId, ProviderStatus } from '../types.js';
import { AnthropicAdapter } from './anthropic.js';
import { GeminiAdapter } from './gemini.js';
import { OpenAIAdapter } from './openai.js';
import type { AIProviderAdapter } from './types.js';

export type ProviderRegistry = Record<ProviderId, AIProviderAdapter>;

export function createProviderRegistry(): ProviderRegistry {
  return {
    gemini: new GeminiAdapter(),
    anthropic: new AnthropicAdapter(),
    openai: new OpenAIAdapter(),
  };
}

export function getProviderStatuses(
  registry: ProviderRegistry,
  config: AppConfig
): ProviderStatus[] {
  return (['gemini', 'anthropic', 'openai'] as const).map((id) => ({
    id,
    label: registry[id].label,
    configured: config.providers[id].apiKey.length > 0,
    defaultModel: config.providers[id].defaultModel,
    supportsImages: registry[id].supportsImages,
  }));
}
