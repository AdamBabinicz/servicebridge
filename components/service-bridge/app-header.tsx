'use client'

import { Moon, Sun } from 'lucide-react'
import { SegmentedToggle, type SegmentedOption } from '@/components/service-bridge/segmented-toggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTheme, type Theme } from '@/hooks/use-theme'
import type { Language } from '@/src/i18n/config'
import { useLocale } from '@/src/i18n/locale-provider'

type AppHeaderProps = {
  byokActive: boolean
  onOpenSettings: () => void
}

export function AppHeader({ byokActive, onOpenSettings }: AppHeaderProps) {
  const { t, locale, setLocale } = useLocale()
  const { theme, setTheme } = useTheme()

  const languageOptions: SegmentedOption<Language>[] = [
    { value: 'en', label: t('locale.en') },
    { value: 'pl', label: t('locale.pl') },
  ]
  const themeOptions: SegmentedOption<Theme>[] = [
    { value: 'light', label: t('theme.light'), icon: Sun },
    { value: 'dark', label: t('theme.dark'), icon: Moon },
  ]
  const modeLabel = byokActive ? t('header.modeByok') : t('header.modeZeroKey')

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-6">
        <div className="min-w-0">
          <h1 className="break-words text-lg font-semibold tracking-tight">{t('header.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('header.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedToggle
            label={t('header.languageGroup')}
            value={locale}
            options={languageOptions}
            onChange={setLocale}
          />
          <SegmentedToggle label={t('header.themeGroup')} value={theme} options={themeOptions} onChange={setTheme} />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-2 px-4 pb-3 md:px-6">
        <Badge variant="outline">{t('header.spec')}</Badge>
        <Badge variant={byokActive ? 'default' : 'secondary'}>{t('header.mode', { mode: modeLabel })}</Badge>
        <Button variant="outline" size="sm" className="ml-auto" onClick={onOpenSettings}>
          {t('header.settings')}
        </Button>
      </div>
    </header>
  )
}
