'use client'

import { useId } from 'react'
import { LineMatcher } from '@/components/service-bridge/line-matcher'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  activeLines,
  formatMoney,
  formatQuantity,
  linePositionKey,
  offerUnitKey,
  requestLineLabel,
  type LineId,
  type LineMatch,
  type QuoteParams,
  type SiteQuote,
} from '@/lib/quote'
import { lineEvidenceHash } from '@/lib/provenance'
import type { RobotsDecision, SiteExtract } from '@/lib/types'
import { useLocale } from '@/src/i18n/locale-provider'
import { translateMessage } from '@/src/i18n/translate'

const NO_VALUE = '—'
const MAX_LISTED_OFFERS = 12

type QuoteCardProps = {
  extract: SiteExtract
  quote: SiteQuote | undefined
  params: QuoteParams
  siteMatches: Partial<Record<LineId, LineMatch>>
  onMatchChange: (lineId: LineId, patch: LineMatch) => void
  onPrepareInquiry: () => void
}

export function QuoteCard({
  extract,
  quote,
  params,
  siteMatches,
  onMatchChange,
  onPrepareInquiry,
}: QuoteCardProps) {
  const headingId = useId()
  const { t, locale } = useLocale()
  const hasLines = Boolean(quote && quote.lines.length > 0)
  const totals = Object.entries(quote?.totals ?? {}).map(([currency, amount]) =>
    formatMoney(amount, currency, locale),
  )
  const missingLabels = quote?.missing.map((lineId) => requestLineLabel(lineId, params[lineId], t)).join(', ') ?? ''
  const lineIds = activeLines(params)

  return (
    <article aria-labelledby={headingId} className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={headingId} className="text-base font-semibold break-words">
            {extract.businessName}
          </h3>
          {isHttpUrl(extract.sourceUrl) ? (
            <a
              href={extract.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm break-all text-primary underline underline-offset-4"
            >
              {extract.sourceUrl}
            </a>
          ) : (
            <p className="text-sm break-all text-muted-foreground">{extract.sourceUrl}</p>
          )}
          {extract.renderedFallback ? <Badge variant="secondary">{t('extraction.renderedBadge')}</Badge> : null}
        </div>
        <RobotsBadge robots={extract.robots} />
      </header>

      {extract.warnings.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-lg bg-accent p-3 text-sm text-accent-foreground">
          {extract.warnings.map((warning) => (
            <li key={warning.key}>{translateMessage(t, warning)}</li>
          ))}
        </ul>
      ) : null}

      <section aria-labelledby={`${headingId}-services`} className="flex flex-col gap-2">
        <h4 id={`${headingId}-services`} className="text-sm font-semibold">
          {t('quoteCard.servicesHeading')}
        </h4>
        {extract.offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('quoteCard.noPrices')}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {extract.offers.slice(0, MAX_LISTED_OFFERS).map((offer) => (
              <li key={offer.id} className="min-w-0 rounded-md border p-2.5 text-sm">
                <p className="font-medium break-words">{offer.name || t('offer.unnamed')}</p>
                <p className="text-muted-foreground">
                  {formatMoney(offer.price, offer.currency, locale)} · {t(offerUnitKey(offer.unit))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {lineIds.length > 0 ? (
        <section aria-labelledby={`${headingId}-match`} className="flex flex-col gap-3">
          <h4 id={`${headingId}-match`} className="text-sm font-semibold">
            {t('match.heading')}
          </h4>
          {lineIds.map((lineId) => (
            <LineMatcher
              key={lineId}
              lineId={lineId}
              line={params[lineId]}
              offers={extract.offers}
              match={siteMatches[lineId]}
              onChange={(patch) => onMatchChange(lineId, patch)}
            />
          ))}
        </section>
      ) : null}

      <section aria-labelledby={`${headingId}-quote`} className="flex flex-col gap-3">
        <h4 id={`${headingId}-quote`} className="text-sm font-semibold">
          {t('quoteCard.quoteHeading')}
        </h4>
        {hasLines && quote ? (
          <ul className="flex flex-col gap-3">
            {quote.lines.map((line) => (
              <li key={line.lineId} className="flex min-w-0 flex-col gap-1.5 rounded-md border p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="min-w-0 text-sm font-medium break-words">
                    {t('quoteCard.lineTitle', {
                      line: t(linePositionKey(line.lineId)),
                      name: line.offerName || t('offer.unnamed'),
                    })}
                  </p>
                  <p className="font-mono text-sm tabular-nums">
                    {formatMoney(line.subtotal, line.currency, locale)}
                  </p>
                </div>
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>
                    {t('quoteCard.lineMath', {
                      quantity: formatQuantity(line, t),
                      price: formatMoney(line.unitPrice, line.currency, locale),
                    })}
                  </span>
                  {line.assumedUnit ? <Badge variant="outline">{t('quoteCard.unitUnspecified')}</Badge> : null}
                  {line.comparable ? null : (
                    <span className="text-destructive">{t('quoteCard.notInTotal')}</span>
                  )}
                </p>
                <details className="text-xs">
                  <summary className="cursor-pointer text-primary">{t('quoteCard.provenance')}</summary>
                  <p className="mt-2 text-muted-foreground">{translateMessage(t, line.provenance.locator)}</p>
                  {line.provenance.sourceUrl && line.provenance.sourceUrl !== extract.sourceUrl && isHttpUrl(line.provenance.sourceUrl) ? (
                    <a
                      href={line.provenance.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block text-xs break-all text-primary underline underline-offset-4"
                    >
                      {line.provenance.sourceUrl}
                    </a>
                  ) : null}
                  <blockquote className="mt-1 rounded bg-muted p-2 font-mono break-words text-foreground">
                    {line.provenance.verbatim}
                  </blockquote>
                  <p className="mt-1.5 font-mono text-[11px] break-all text-muted-foreground">
                    {t('quoteCard.evidenceHash', { hash: lineEvidenceHash(line, extract.sourceUrl) })}
                  </p>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t('quoteCard.noRate')}</p>
        )}
        {quote && quote.missing.length > 0 ? (
          <p className="text-sm text-muted-foreground">{t('quoteCard.notOffered', { categories: missingLabels })}</p>
        ) : null}
        <p className="text-base font-semibold">{t('quoteCard.total', { total: totals.join(' + ') || NO_VALUE })}</p>
      </section>

      <ContactList extract={extract} />

      <footer className="flex justify-end">
        <Button type="button" onClick={onPrepareInquiry}>
          {t('quoteCard.prepare')}
        </Button>
      </footer>
    </article>
  )
}

function RobotsBadge({ robots }: { robots: RobotsDecision }) {
  const { t } = useLocale()
  let label: string
  let variant: 'outline' | 'secondary' | 'destructive'
  if (!robots.checked) {
    label = t('quoteCard.robotsNotApplicable')
    variant = 'outline'
  } else if (robots.allowed) {
    label = t('quoteCard.robotsAllowed')
    variant = 'secondary'
  } else {
    label = t('quoteCard.robotsDisallowed')
    variant = 'destructive'
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Badge variant={variant}>{label}</Badge>
      <p className="max-w-xs text-right text-xs text-muted-foreground">{translateMessage(t, robots.note)}</p>
    </div>
  )
}

function ContactList({ extract }: { extract: SiteExtract }) {
  const { t } = useLocale()
  const { emails, phones, links } = extract.contacts
  if (emails.length === 0 && phones.length === 0 && links.length === 0) return null
  return (
    <section aria-label={t('quoteCard.contacts')} className="flex flex-col gap-1 text-sm">
      {emails.length > 0 ? (
        <p>
          {t('quoteCard.email')}{' '}
          {emails.map((email, index) => (
            <span key={email}>
              {index > 0 ? ', ' : null}
              <a href={`mailto:${email}`} className="text-primary underline underline-offset-4">
                {email}
              </a>
            </span>
          ))}
        </p>
      ) : null}
      {phones.length > 0 ? <p>{t('quoteCard.phone', { phones: phones.join(', ') })}</p> : null}
    </section>
  )
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}
