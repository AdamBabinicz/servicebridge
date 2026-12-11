import { INTL_LOCALES, type Language } from './config'
import { en, type TranslationKey } from './en'
import type { Message, MessageParam } from './message'
import { pl } from './pl'

export type TranslateParams = Record<string, MessageParam>
export type Translate = (key: TranslationKey, params?: TranslateParams) => string
export type Translator = { language: Language; t: Translate }
export type TranslatorOptions = { plainText?: boolean }

const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { en, pl }
const PLACEHOLDER_PATTERN = /\{(\w+)\}/g
const POLISH_ORPHAN_PATTERN = /(^|[\s(\u201E"'«])([aiouwzAIOUWZ]|do|od|na|po|za|ze|we|ku|Do|Od|Na|Po|Za|Ze|We|Ku) (?=\S)/g
const PLAIN_TEXT_KEYS: ReadonlySet<TranslationKey> = new Set(['meta.title'])

export function preventPolishOrphans(text: string): string {
  let prev: string
  let result = text
  do {
    prev = result
    result = result.replace(POLISH_ORPHAN_PATTERN, '$1$2\u00A0')
  } while (result !== prev)
  return result
}

export function createTranslator(language: Language, options?: TranslatorOptions): Translator {
  const dictionary = DICTIONARIES[language]
  const plainText = options?.plainText === true
  const t: Translate = (key, params) => {
    const formatted = dictionary[key].replace(PLACEHOLDER_PATTERN, (placeholder: string, name: string) => {
      const value = params?.[name]
      if (value === undefined) return placeholder
      if (typeof value === 'number') return formatNumber(value, language)
      if (typeof value === 'string') return value
      return t(value.key, value.params)
    })
    if (language === 'pl' && !plainText && !PLAIN_TEXT_KEYS.has(key)) {
      return preventPolishOrphans(formatted)
    }
    return formatted
  }
  return { language, t }
}

export function translateMessage(t: Translate, message: Message): string {
  return t(message.key, message.params)
}

export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(INTL_LOCALES[language], { maximumFractionDigits: 2 }).format(value)
}
