'use client'

import { useId, useState, type ChangeEvent, type FormEvent } from 'react'
import { selectClassName, textareaMonoClassName } from '@/components/service-bridge/field-classes'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { type SourceEntry, type Workbench } from '@/hooks/use-workbench'
import { SAMPLE_PRESETS } from '@/lib/sample-sites'
import type { TranslationKey } from '@/src/i18n/en'
import { useLocale } from '@/src/i18n/locale-provider'
import { translateMessage } from '@/src/i18n/translate'

type SourcesPanelProps = {
  workbench: Workbench
}

export function SourcesPanel({ workbench }: SourcesPanelProps) {
  const { t } = useLocale()
  const urlId = useId()
  const pasteLabelId = useId()
  const pasteHtmlId = useId()
  const [pasteLabel, setPasteLabel] = useState('')
  const [pasteHtml, setPasteHtml] = useState('')

  function submitUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    workbench.addUrl(workbench.urlDraft)
    workbench.setUrlDraft('')
  }

  function submitPaste(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    workbench.addPaste(pasteHtml, pasteLabel)
    setPasteHtml('')
    setPasteLabel('')
  }

  return (
    <section
      aria-labelledby="sources-heading"
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs"
    >
      <h2 id="sources-heading" className="text-sm font-semibold">
        {t('sources.heading')}
      </h2>

      <form onSubmit={submitUrl} className="flex min-w-0 gap-2">
        <Label htmlFor={urlId} className="sr-only">
          {t('sources.urlLabel')}
        </Label>
        <Input
          id={urlId}
          type="url"
          inputMode="url"
          placeholder={t('sources.urlPlaceholder')}
          value={workbench.urlDraft}
          onChange={(event) => workbench.setUrlDraft(event.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="secondary" className="shrink-0">
          {t('sources.add')}
        </Button>
      </form>

      <ExampleSelect workbench={workbench} />

      <details className="rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">{t('sources.pasteToggle')}</summary>
        <form onSubmit={submitPaste} className="mt-3 flex flex-col gap-2">
          <Label htmlFor={pasteLabelId}>{t('sources.pasteLabel')}</Label>
          <Input
            id={pasteLabelId}
            placeholder={t('sources.pastePlaceholder')}
            value={pasteLabel}
            onChange={(event) => setPasteLabel(event.target.value)}
          />
          <Label htmlFor={pasteHtmlId}>{t('sources.pasteContent')}</Label>
          <Textarea
            id={pasteHtmlId}
            rows={5}
            className={textareaMonoClassName}
            value={pasteHtml}
            onChange={(event) => setPasteHtml(event.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={pasteHtml.trim().length === 0}>
            {t('sources.pasteSubmit')}
          </Button>
        </form>
      </details>

      {workbench.sources.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('sources.empty')}</p>
      ) : (
        <ul aria-label={t('sources.listLabel')} className="flex flex-col gap-2">
          {workbench.sources.map((source) => (
            <SourceRow key={source.id} source={source} onRemove={() => workbench.removeSource(source.id)} />
          ))}
        </ul>
      )}
    </section>
  )
}

function ExampleSelect({ workbench }: { workbench: Workbench }) {
  const { t } = useLocale()
  const id = useId()

  function loadExample(event: ChangeEvent<HTMLSelectElement>) {
    const preset = SAMPLE_PRESETS.find((candidate) => candidate.id === event.target.value)
    if (!preset) return
    if (preset.source.kind === 'url') workbench.addUrl(preset.source.url)
    else if (preset.source.kind === 'html') workbench.addPaste(preset.source.html, t(preset.labelKey))
    else preset.source.sites.forEach((site) => workbench.addPaste(site.html, t(site.labelKey)))
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="sr-only">
        {t('sources.loadExample')}
      </Label>
      <select id={id} className={selectClassName} value="" onChange={loadExample}>
        <option value="" disabled>
          {t('sources.loadExample')}
        </option>
        {SAMPLE_PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {t(preset.labelKey)}
          </option>
        ))}
      </select>
    </div>
  )
}

function SourceRow({ source, onRemove }: { source: SourceEntry; onRemove: () => void }) {
  const { t } = useLocale()
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-lg border p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{source.extract?.businessName ?? source.label}</p>
          <p className="truncate text-xs text-muted-foreground">{source.url ?? t('sources.pastedSource')}</p>
        </div>
        <StatusBadge status={source.status} />
      </div>
      {source.error ? (
        <p role="alert" className="text-xs break-words text-destructive">
          {translateMessage(t, source.error)}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('sources.removeNamed', { label: source.label })}
          onClick={onRemove}
        >
          {t('sources.remove')}
        </Button>
      </div>
    </li>
  )
}

const STATUS_KEYS: Record<SourceEntry['status'], TranslationKey> = {
  idle: 'status.idle',
  loading: 'status.loading',
  ready: 'status.ready',
  error: 'status.error',
}

function StatusBadge({ status }: { status: SourceEntry['status'] }) {
  const { t } = useLocale()
  const variant = status === 'error' ? 'destructive' : status === 'ready' ? 'default' : 'outline'
  return <Badge variant={variant}>{t(STATUS_KEYS[status])}</Badge>
}
