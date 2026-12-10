'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { LOCALE_STORAGE_KEY, readStoredChoice, writeStoredChoice } from '@/lib/storage'
import type { Language } from './config'
import { createTranslator, type Translate, type Translator } from './translate'

const LANGUAGES: readonly Language[] = ['en', 'pl']
const DEFAULT_LOCALE: Language = 'en'

type LocaleContextValue = {
  locale: Language
  setLocale: (locale: Language) => void
  t: Translate
  translator: Translator
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

const localeListeners = new Set<() => void>()

function subscribeToLocale(onChange: () => void) {
  localeListeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    localeListeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function readLocale(): Language {
  return readStoredChoice(LOCALE_STORAGE_KEY, LANGUAGES) ?? DEFAULT_LOCALE
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeToLocale, readLocale, () => DEFAULT_LOCALE)
  const translator = useMemo(() => createTranslator(locale), [locale])

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = translator.t('meta.title')
  }, [locale, translator])

  const setLocale = useCallback((next: Language) => {
    writeStoredChoice(LOCALE_STORAGE_KEY, next)
    localeListeners.forEach((listener) => listener())
  }, [])

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, t: translator.t, translator }),
    [locale, setLocale, translator],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext)
  if (!context) throw new Error('useLocale must be used inside LocaleProvider')
  return context
}
