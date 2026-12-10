'use client'

import { useId, type ChangeEvent } from 'react'
import { selectClassName } from '@/components/service-bridge/field-classes'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  formatAmount,
  formatMoney,
  offerUnitKey,
  QUOTE_UNITS,
  requestLineLabel,
  unitOptionKey,
  type LineId,
  type LineMatch,
  type QuoteUnit,
  type RequestLine,
} from '@/lib/quote'
import type { SiteOffer } from '@/lib/types'
import { useLocale } from '@/src/i18n/locale-provider'

type LineMatcherProps = {
  lineId: LineId
  line: RequestLine
  offers: SiteOffer[]
  match: LineMatch | undefined
  onChange: (patch: LineMatch) => void
}

export function LineMatcher({ lineId, line, offers, match, onChange }: LineMatcherProps) {
  const { t, locale } = useLocale()
  const ids = { offer: useId(), unit: useId(), quantity: useId() }

  function handleOffer(event: ChangeEvent<HTMLSelectElement>) {
    onChange({ offerId: event.target.value || undefined })
  }

  function handleUnit(event: ChangeEvent<HTMLSelectElement>) {
    onChange({ unit: (event.target.value || undefined) as QuoteUnit | undefined })
  }

  function handleQuantity(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value.trim()
    const parsed = Number(raw)
    onChange({ quantity: raw === '' || !Number.isFinite(parsed) || parsed < 0 ? undefined : parsed })
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium break-words">{requestLineLabel(lineId, line, t)}</legend>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={ids.offer}>{t('match.offer')}</Label>
        <select id={ids.offer} className={selectClassName} value={match?.offerId ?? ''} onChange={handleOffer}>
          <option value="">{t('match.auto')}</option>
          {offers.map((offer) => (
            <option key={offer.id} value={offer.id}>
              {`${offer.name || t('offer.unnamed')} — ${formatMoney(offer.price, offer.currency, locale)} ${t(offerUnitKey(offer.unit))}`}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={ids.unit}>{t('match.unit')}</Label>
        <select id={ids.unit} className={selectClassName} value={match?.unit ?? ''} onChange={handleUnit}>
          <option value="">{t('match.unitAuto')}</option>
          {QUOTE_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {t(unitOptionKey(unit))}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={ids.quantity}>{t('match.quantity')}</Label>
        <Input
          id={ids.quantity}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          placeholder={String(line.quantity)}
          value={match?.quantity ?? ''}
          onChange={handleQuantity}
        />
        <p className="text-xs text-muted-foreground">
          {t('match.quantityHint', { quantity: formatAmount(line.quantity) })}
        </p>
      </div>
    </fieldset>
  )
}
