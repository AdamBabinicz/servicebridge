'use client'

import { useCallback } from 'react'
import useSWR from 'swr'
import {
  DEFAULT_AI_SETTINGS,
  readStoredAiSettings,
  writeStoredAiSettings,
  type AiSettings,
} from '@/lib/ai-settings'

const AI_SETTINGS_KEY = 'service-bridge/ai-settings'

export function useAiSettings() {
  const { data, mutate } = useSWR(AI_SETTINGS_KEY, readStoredAiSettings, {
    fallbackData: DEFAULT_AI_SETTINGS,
    revalidateOnFocus: false,
  })

  const save = useCallback(
    async (next: AiSettings) => {
      writeStoredAiSettings(next)
      await mutate(next, { revalidate: false })
    },
    [mutate],
  )

  return { settings: data ?? DEFAULT_AI_SETTINGS, save }
}
