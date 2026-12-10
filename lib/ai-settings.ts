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

const OTARI_HOSTS = new Set(['api.otari.ai', 'eu.api.otari.ai'])

export function normalizeApiKey(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const withoutBearer = trimmed.replace(/^bearer\s+/i, '').trim()
  if (/[\r\n\s]/.test(withoutBearer) || /OTARI_API_KEY=/i.test(withoutBearer)) {
    const otariMatch = withoutBearer.match(/(?:OTARI_API_KEY\s*=\s*)?(otk_[A-Za-z0-9_-]+?)(?=curl\s+[^\s]*https?:|[\r\n\s]|$)/i)
    if (otariMatch) return otariMatch[1]
    const skMatch = withoutBearer.match(/\b(sk-[A-Za-z0-9_-]+)\b/)
    if (skMatch) return skMatch[1]
  }
  return withoutBearer
}

export function normalizeOtariEndpoint(baseUrl: string, apiKey: string): string {
  const trimmedUrl = baseUrl.trim().replace(/\/+$/, '')
  if (!trimmedUrl) return ''
  try {
    const parsed = new URL(trimmedUrl)
    const host = parsed.hostname.toLowerCase()
    if (!OTARI_HOSTS.has(host)) return trimmedUrl
    const cleanKey = normalizeApiKey(apiKey)
    if (!cleanKey) return trimmedUrl
    const isEuKey = /^otk_(?:v\d+_)?eu_/i.test(cleanKey)
    if (isEuKey && host !== 'eu.api.otari.ai') {
      parsed.hostname = 'eu.api.otari.ai'
      return parsed.toString().replace(/\/+$/, '')
    }
    if (!isEuKey && /^otk_/i.test(cleanKey) && host !== 'api.otari.ai') {
      parsed.hostname = 'api.otari.ai'
      return parsed.toString().replace(/\/+$/, '')
    }
    return trimmedUrl
  } catch {
    return trimmedUrl
  }
}

export function normalizeAiSettings(settings: AiSettings): AiSettings {
  const apiKey = normalizeApiKey(settings.apiKey)
  return {
    provider: settings.provider,
    baseUrl: normalizeOtariEndpoint(settings.baseUrl, apiKey),
    model: settings.model.trim(),
    apiKey,
  }
}

export function isByokConfigured(settings: AiSettings): boolean {
  const normalized = normalizeAiSettings(settings)
  return (
    normalized.apiKey.length > 0 &&
    normalized.baseUrl.length > 0 &&
    normalized.model.length > 0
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
    return normalizeAiSettings({
      provider: isProviderId(parsed.provider) ? parsed.provider : DEFAULT_AI_SETTINGS.provider,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULT_AI_SETTINGS.baseUrl,
      model: typeof parsed.model === 'string' ? parsed.model : DEFAULT_AI_SETTINGS.model,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    })
  } catch {
    return DEFAULT_AI_SETTINGS
  }
}

export function writeStoredAiSettings(settings: AiSettings): void {
  try {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(normalizeAiSettings(settings)))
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
