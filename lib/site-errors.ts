import type { TranslationKey } from '@/src/i18n/en'
import { message, type Message } from '@/src/i18n/message'

const SITE_ERROR_KEYS: Record<string, TranslationKey> = {
  rate_limited: 'errors.rate_limited',
  invalid_body: 'errors.invalid_body',
  invalid_url: 'errors.invalid_url',
  unsafe_target: 'errors.unsafe_target',
  robots_disallowed: 'errors.robots_disallowed',
  upstream_error: 'errors.upstream_error',
  unsupported_content: 'errors.unsupported_content',
  timeout: 'errors.timeout',
  too_large: 'errors.too_large',
  redirect_loop: 'errors.redirect_loop',
  network: 'errors.network',
  internal: 'errors.internal',
}

export function siteFailureMessage(code: string, detail?: Record<string, string | number>): Message {
  const key = SITE_ERROR_KEYS[code] ?? 'errors.internal'
  return detail ? message(key, detail) : message(key)
}
