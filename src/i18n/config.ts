export const LANGUAGES = ['en', 'pl'] as const

export type Language = (typeof LANGUAGES)[number]

export const INTL_LOCALES: Record<Language, string> = {
  en: 'en-US',
  pl: 'pl-PL',
}
