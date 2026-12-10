'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { readStoredChoice, THEME_STORAGE_KEY, writeStoredChoice } from '@/lib/storage'

export type Theme = 'light' | 'dark'

const THEMES: readonly Theme[] = ['light', 'dark']
const DEFAULT_THEME: Theme = 'light'

const themeListeners = new Set<() => void>()

function subscribeToTheme(onChange: () => void) {
  themeListeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    themeListeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function readTheme(): Theme {
  return readStoredChoice(THEME_STORAGE_KEY, THEMES) ?? DEFAULT_THEME
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, () => DEFAULT_THEME)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const setTheme = useCallback((next: Theme) => {
    writeStoredChoice(THEME_STORAGE_KEY, next)
    themeListeners.forEach((listener) => listener())
  }, [])

  return { theme, setTheme }
}
