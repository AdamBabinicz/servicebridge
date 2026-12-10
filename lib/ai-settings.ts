import type { TranslationKey } from '@/src/i18n/en'

export type ProviderId = 'otari' | 'openrouter' | 'custom'

export type AiSettings = {
  provider: ProviderId
  baseUrl: string
  model: string
  apiKey: string
}

export const PROVIDER_PRESETS: Record<ProviderId, { labelKey: TranslationKey; baseUrl: string; model: string }> = {
  otari: {
    labelKey: 'provider.otari',
    baseUrl: 'https://api.otari.ai/api/v1',
    model: 'alibaba/qwen3.8-flash',
  },
  openrouter: {
    labelKey: 'provider.openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
  },
  custom: {
    labelKey: 'provider.custom',
    baseUrl: '',
    model: '',
  },
}

export const AI_SETTINGS_STORAGE_KEY = 'servicebridge.ai-settings.v1'

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'otari',
  baseUrl: PROVIDER_PRESETS.otari.baseUrl,
  model: PROVIDER_PRESETS.otari.model,
  apiKey: '',
}

export function isByokConfigured(settings: AiSettings): boolean {
  return (
    settings.apiKey.trim().length > 0 &&
    settings.baseUrl.trim().length > 0 &&
    settings.model.trim().length > 0
  )
}

export function isValidBaseUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.username === '' && url.password === ''
  } catch {
    return false
  }
}

function isProviderId(value: unknown): value is ProviderId {
  return value === 'otari' || value === 'openrouter' || value === 'custom'
}

/**
 * Settings live in this browser only. The key is sent by the browser directly to the
 * router the visitor selected; it never passes through the ServiceBridge server.
 */
export function readStoredAiSettings(): AiSettings {
  if (typeof window === 'undefined') return DEFAULT_AI_SETTINGS
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_AI_SETTINGS
    const parsed = JSON.parse(raw) as Partial<Record<keyof AiSettings, unknown>>
    return {
      provider: isProviderId(parsed.provider) ? parsed.provider : DEFAULT_AI_SETTINGS.provider,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULT_AI_SETTINGS.baseUrl,
      model: typeof parsed.model === 'string' ? parsed.model : DEFAULT_AI_SETTINGS.model,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    }
  } catch {
    return DEFAULT_AI_SETTINGS
  }
}

export function writeStoredAiSettings(settings: AiSettings): void {
  try {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage can be unavailable (private mode); the session keeps working without persistence.
  }
}

export function clearStoredAiSettings(): void {
  try {
    window.localStorage.removeItem(AI_SETTINGS_STORAGE_KEY)
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
