export const LOCALE_STORAGE_KEY = 'servicebridge.locale'
export const THEME_STORAGE_KEY = 'servicebridge.theme'

/** Reads a persisted choice; returns null when storage is blocked or holds an unknown value. */
export function readStoredChoice<T extends string>(key: string, choices: readonly T[]): T | null {
  try {
    const stored = window.localStorage.getItem(key)
    return choices.find((choice) => choice === stored) ?? null
  } catch {
    return null
  }
}

export function writeStoredChoice(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be blocked (private browsing, disabled site data); the choice still applies for this visit.
  }
}

/** Applies a stored dark theme before first paint so the page never flashes light. Must match THEME_STORAGE_KEY. */
export const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='dark'){document.documentElement.classList.add('dark')}}catch(e){}})();`
