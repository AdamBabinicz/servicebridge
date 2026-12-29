'use client'

import { Button } from '@/components/ui/button'
import { useLocale } from '@/src/i18n/locale-provider'
import { buildLocalizationPrompt, PARTNER_REQUEST_PREVIEW_LIMIT } from '@/lib/runtime-peer'

type ConsentCardProps = {
  peer: { label: string; origin: string; purpose: string }
  summary: string
  targetLanguage: 'en' | 'pl'
  onAllow: () => void
  onDecline: () => void
}

export function ConsentCard({ peer, summary, targetLanguage, onAllow, onDecline }: ConsentCardProps) {
  const { t } = useLocale()
  const outgoing = buildLocalizationPrompt(summary, targetLanguage)
  const preview = outgoing.slice(0, PARTNER_REQUEST_PREVIEW_LIMIT)

  return (
    <div
      role="group"
      aria-label={t('consent.groupLabel', { label: peer.label })}
      className="flex flex-col gap-3 rounded-lg border bg-muted p-4 text-sm"
    >
      <p className="font-semibold">{t('consent.heading')}</p>
      <p>
        {t('consent.origin')} <code className="font-mono text-xs break-all">{peer.origin}</code>
      </p>
      <p>{t('consent.purpose', { purpose: peer.purpose })}</p>
      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground">{t('consent.preview', { count: PARTNER_REQUEST_PREVIEW_LIMIT })}</p>
        <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap break-all">
          {preview}
        </pre>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onDecline}>
          {t('consent.decline')}
        </Button>
        <Button type="button" onClick={onAllow}>
          {t('consent.allow')}
        </Button>
      </div>
    </div>
  )
}
