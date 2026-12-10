'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/src/i18n/locale-provider'

type CopyButtonProps = {
  text: string
  label: string
  disabled?: boolean
}

export function CopyButton({ text, label, disabled = false }: CopyButtonProps) {
  const { t } = useLocale()
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleCopy} disabled={disabled || text.length === 0}>
      {copied ? t('copy.copied') : label}
      <span className="sr-only" aria-live="polite">
        {copied ? t('copy.copiedAnnounce') : ''}
      </span>
    </Button>
  )
}
