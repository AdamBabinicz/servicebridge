import type { OfferUnit, SiteOffer, SourceProvenance } from '@/lib/types'
import { INTL_LOCALES, type Language } from '@/src/i18n/config'
import type { TranslationKey } from '@/src/i18n/en'
import type { Translate } from '@/src/i18n/translate'

export const LINE_IDS = ['primary', 'secondary'] as const
export type LineId = (typeof LINE_IDS)[number]

export const QUOTE_UNITS = ['m2', 'hour', 'item', 'km', 'session'] as const
export type QuoteUnit = (typeof QUOTE_UNITS)[number]

/** A requested quantity. Its unit comes from the matched offer's price basis, never from the request form. */
export type RequestLine = { quantity: number }
export type QuoteParams = Record<LineId, RequestLine>

/** Manual choices per site and request line. Undefined fields fall back to automatic matching, the request quantity and the page's stated unit. */
export type LineMatch = { offerId?: string; quantity?: number; unit?: QuoteUnit }
export type MatchState = Record<string, Partial<Record<LineId, LineMatch>>>

export const DEFAULT_PARAMS: QuoteParams = {
  primary: { quantity: 1 },
  secondary: { quantity: 0 },
}

export type QuoteLine = {
  lineId: LineId
  offerKey: string
  offerName: string
  unitPrice: number
  currency: string
  offerUnit: OfferUnit
  /** Unit the quantity is expressed in; null when the page states no unit and none was chosen. */
  unit: QuoteUnit | null
  quantity: number
  subtotal: number
  comparable: boolean
  assumedUnit: boolean
  provenance: SourceProvenance
}

export type SiteQuote = {
  siteKey: string
  lines: QuoteLine[]
  missing: LineId[]
  totals: Record<string, number>
}

const QUANTITY_KEYS: Record<QuoteUnit, TranslationKey> = {
  m2: 'quantity.m2',
  hour: 'quantity.hour',
  item: 'quantity.item',
  km: 'quantity.km',
  session: 'quantity.session',
}

const UNIT_OPTION_KEYS: Record<QuoteUnit, TranslationKey> = {
  m2: 'unitOption.m2',
  hour: 'unitOption.hour',
  item: 'unitOption.item',
  km: 'unitOption.km',
  session: 'unitOption.session',
}

const OFFER_UNIT_KEYS: Record<OfferUnit, TranslationKey> = {
  m2: 'unit.m2',
  hour: 'unit.hour',
  item: 'unit.item',
  km: 'unit.km',
  unspecified: 'unit.unspecified',
}

const LINE_POSITION_KEYS: Record<LineId, TranslationKey> = {
  primary: 'quote.primary',
  secondary: 'quote.secondary',
}

const TOKEN_MIN_LENGTH = 3
const STEM_MIN_LENGTH = 4
const STEM_LENGTH = 5
const STOPWORDS = new Set([
  'the', 'and', 'for', 'per', 'with', 'from', 'not', 'but', 'are', 'you', 'our', 'all', 'one', 'two',
  'dla', 'oraz', 'lub', 'nie', 'bez', 'czy', 'pod', 'nad', 'przy', 'jak', 'jest', 'są', 'sa', 'tej', 'ten',
])

export function offerKeyOf(siteKey: string, offerId: string): string {
  return `${siteKey}/${offerId}`
}

export function isLineId(value: unknown): value is LineId {
  return LINE_IDS.some((lineId) => lineId === value)
}

export function activeLines(params: QuoteParams): LineId[] {
  return LINE_IDS.filter((lineId) => params[lineId].quantity > 0)
}

export function unitOptionKey(unit: QuoteUnit): TranslationKey {
  return UNIT_OPTION_KEYS[unit]
}

export function offerUnitKey(unit: OfferUnit): TranslationKey {
  return OFFER_UNIT_KEYS[unit]
}

export function linePositionKey(lineId: LineId): TranslationKey {
  return LINE_POSITION_KEYS[lineId]
}

export function formatAmount(value: number): number {
  return Math.round(value * 100) / 100
}

export function formatQuantity(line: Pick<QuoteLine, 'quantity' | 'unit'>, t: Translate): string {
  const quantity = formatAmount(line.quantity)
  return line.unit ? t(QUANTITY_KEYS[line.unit], { quantity }) : t('quantity.unspecified', { quantity })
}

export function requestLineLabel(lineId: LineId, line: RequestLine, t: Translate): string {
  return t('quote.requestLine', {
    position: t(linePositionKey(lineId)),
    quantity: formatAmount(line.quantity),
  })
}

function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= TOKEN_MIN_LENGTH && !STOPWORDS.has(word))
}

/** Counts offer-name words matching the request: exact match for 3-char tokens (so "car" never matches "carpet"), stem match for 4+. */
export function relevance(requestText: string, offerName: string): number {
  const requestWords = words(requestText)
  return words(offerName).filter((word) => {
    if (word.length < STEM_MIN_LENGTH) {
      return requestWords.includes(word)
    }
    const stem = word.slice(0, STEM_LENGTH)
    return requestWords.some((requestWord) => requestWord.startsWith(stem))
  }).length
}

/** Ranks offers by how well their names match the request. The unit is part of each offer, so it never excludes one. */
export function autoMatchOffer(
  offers: SiteOffer[],
  requestText: string,
  taken: ReadonlySet<string>,
): SiteOffer | null {
  const ranked = offers
    .map((offer, index) => ({ offer, index, score: relevance(requestText, offer.name) }))
    .filter(({ offer }) => !taken.has(offer.id))
    .sort((a, b) => b.score - a.score || a.index - b.index)
  return ranked[0]?.offer ?? null
}

/** The unit the page states for an offer, or null when the page states none. */
function statedUnit(offer: SiteOffer): QuoteUnit | null {
  return offer.unit === 'unspecified' ? null : offer.unit
}

export function computeSiteQuote({
  siteKey,
  offers,
  params,
  matches,
  requestText,
}: {
  siteKey: string
  offers: SiteOffer[]
  params: QuoteParams
  matches: MatchState
  requestText: string
}): SiteQuote {
  const siteMatches = matches[siteKey] ?? {}
  const lineIds = activeLines(params)
  const taken = new Set<string>()
  for (const lineId of lineIds) {
    const offerId = siteMatches[lineId]?.offerId
    if (offerId && offers.some((offer) => offer.id === offerId)) taken.add(offerId)
  }

  const lines: QuoteLine[] = []
  const missing: LineId[] = []
  const totals: Record<string, number> = {}

  for (const lineId of lineIds) {
    const line = params[lineId]
    const match = siteMatches[lineId]
    const manual = match?.offerId ? offers.find((offer) => offer.id === match.offerId) : undefined
    const offer = manual ?? autoMatchOffer(offers, requestText, taken)
    if (!offer) {
      missing.push(lineId)
      continue
    }

    taken.add(offer.id)
    const quantity = match?.quantity ?? line.quantity
    const unit = match?.unit ?? statedUnit(offer)
    const subtotal = roundMoney(offer.price * quantity)
    const assumedUnit = offer.unit === 'unspecified' && !match?.unit
    const comparable = offer.unit === 'unspecified' || unit === offer.unit

    lines.push({
      lineId,
      offerKey: offerKeyOf(siteKey, offer.id),
      offerName: offer.name,
      unitPrice: offer.price,
      currency: offer.currency,
      offerUnit: offer.unit,
      unit,
      quantity,
      subtotal,
      comparable,
      assumedUnit,
      provenance: offer.provenance,
    })
    if (comparable) totals[offer.currency] = roundMoney((totals[offer.currency] ?? 0) + subtotal)
  }

  return { siteKey, lines, missing, totals }
}

export function formatMoney(amount: number, currency: string, language: Language): string {
  try {
    if (currency === 'PLN' && language === 'en') {
      const formatted = new Intl.NumberFormat(INTL_LOCALES.en, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount)
      return `${formatted} PLN`
    }
    return new Intl.NumberFormat(INTL_LOCALES[language], {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** Returns the shared currency code when all priced quotes use the exact same single currency; otherwise null. */
export function singleComparableCurrency(quotes: SiteQuote[]): string | null {
  const currencies = new Set<string>()
  for (const quote of quotes) {
    for (const currency of Object.keys(quote.totals)) {
      currencies.add(currency)
    }
  }
  if (currencies.size !== 1) return null
  return [...currencies][0] ?? null
}

export function hasMixedCurrencies(quotes: SiteQuote[]): boolean {
  const currencies = new Set<string>()
  for (const quote of quotes) {
    for (const currency of Object.keys(quote.totals)) {
      currencies.add(currency)
    }
  }
  return currencies.size > 1
}
