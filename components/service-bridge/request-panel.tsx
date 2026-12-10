'use client'

import { useId } from 'react'
import { selectClassName } from '@/components/service-bridge/field-classes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Workbench } from '@/hooks/use-workbench'
import type { RequestLine } from '@/lib/quote'
import type { Language } from '@/src/i18n/config'
import { useLocale } from '@/src/i18n/locale-provider'
import { translateMessage } from '@/src/i18n/translate'

type RequestPanelProps = {
  workbench: Workbench
}

const ACTION_BUTTON_CLASS = 'h-auto min-h-8 w-full py-2 text-center whitespace-normal'

export function RequestPanel({ workbench }: RequestPanelProps) {
  const { t } = useLocale()
  const ids = {
    request: useId(),
    language: useId(),
    privateNote: useId(),
    notice: useId(),
  }
  const { params, updateParams } = workbench

  return (
    <section
      aria-labelledby="request-heading"
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs"
    >
      <h2 id="request-heading" className="text-sm font-semibold">
        {t('request.heading')}
      </h2>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.request}>{t('request.label')}</Label>
        <Textarea
          id={ids.request}
          rows={3}
          placeholder={t('request.placeholder')}
          value={workbench.request}
          onChange={(event) => workbench.setRequest(event.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 min-[26rem]:grid-cols-2">
        <RequestLineFields
          label={t('request.primaryQty')}
          line={params.primary}
          onChange={(patch) => updateParams('primary', patch)}
        />
        <RequestLineFields
          label={t('request.secondaryQty')}
          line={params.secondary}
          onChange={(patch) => updateParams('secondary', patch)}
        />
      </div>

      <p className="text-xs text-muted-foreground">{t('request.qtyHint')}</p>

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={ids.language}>{t('request.language')}</Label>
        <select
          id={ids.language}
          className={selectClassName}
          value={workbench.language}
          onChange={(event) => workbench.setLanguage(event.target.value as Language)}
        >
          <option value="en">{t('request.optionEn')}</option>
          <option value="pl">{t('request.optionPl')}</option>
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.privateNote}>{t('request.privateLabel')}</Label>
        <Textarea
          id={ids.privateNote}
          rows={2}
          placeholder={t('request.privatePlaceholder')}
          value={workbench.privateNote}
          onChange={(event) => workbench.setPrivateNote(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="secondary"
          className={ACTION_BUTTON_CLASS}
          onClick={() => void workbench.analyze()}
        >
          {t('request.analyze')}
        </Button>
        <Button
          type="button"
          className={ACTION_BUTTON_CLASS}
          disabled={workbench.isRunning}
          aria-describedby={ids.notice}
          onClick={() => void workbench.runNetwork()}
        >
          {workbench.isRunning ? t('request.running') : t('request.run')}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {workbench.byokActive ? t('request.byokHint') : t('request.zeroKeyHint')}
      </p>

      {workbench.notice ? (
        <p id={ids.notice} role="alert" className="text-sm break-words text-destructive">
          {translateMessage(t, workbench.notice)}
        </p>
      ) : null}
    </section>
  )
}

type RequestLineFieldsProps = {
  label: string
  line: RequestLine
  onChange: (patch: Partial<RequestLine>) => void
}

function RequestLineFields({ label, line, onChange }: RequestLineFieldsProps) {
  const quantityId = useId()

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={quantityId} className="min-w-0">
        <span className="truncate">{label}</span>
      </Label>
      <Input
        id={quantityId}
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={line.quantity}
        onChange={(event) => onChange({ quantity: toNonNegative(event.target.value) })}
      />
    </div>
  )
}

function toNonNegative(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}
