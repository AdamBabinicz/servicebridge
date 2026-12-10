import type { TranslationKey } from './en'

export type MessageParam = string | number | Message

/** A translatable message: a dictionary key plus parameters. Nested messages are translated recursively. */
export type Message = {
  key: TranslationKey
  params?: Record<string, MessageParam>
}

export function message(key: TranslationKey, params?: Record<string, MessageParam>): Message {
  return params ? { key, params } : { key }
}

export class AppError extends Error {
  readonly detail: Message

  constructor(detail: Message) {
    super(detail.key)
    this.name = 'AppError'
    this.detail = detail
  }
}

export function messageFromError(error: unknown, fallback: TranslationKey = 'errors.unexpected'): Message {
  return error instanceof AppError ? error.detail : { key: fallback }
}
