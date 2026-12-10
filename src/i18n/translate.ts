import { INTL_LOCALES, type Language } from './config'
import { en, type TranslationKey } from './en'
import type { Message, MessageParam } from './message'
import { pl } from './pl'

export type TranslateParams = Record<string, MessageParam>
export type Translate = (key: TranslationKey, params?: TranslateParams) => string
export type Translator = { language: Language; t: Translate }

const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { en, pl }
const PLACEHOLDER_PATTERN = /\{(\w+)\}/g

export function createTranslator(language: Language): Translator {
  const dictionary = DICTIONARIES[language]
  const t: Translate = (key, params) =>
    dictionary[key].replace(PLACEHOLDER_PATTERN, (placeholder: string, name: string) => {
      const value = params?.[name]
      if (value === undefined) return placeholder
      if (typeof value === 'number') return formatNumber(value, language)
      if (typeof value === 'string') return value
      return t(value.key, value.params)
    })
  return { language, t }
}

export function translateMessage(t: Translate, message: Message): string {
  return t(message.key, message.params)
}

export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(INTL_LOCALES[language], { maximumFractionDigits: 2 }).format(value)
}
