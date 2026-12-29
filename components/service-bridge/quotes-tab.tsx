'use client'

import { useState } from 'react'
import { CopyButton } from '@/components/service-bridge/copy-button'
import { Button } from '@/components/ui/button'
import { InquiryDialog } from '@/components/service-bridge/inquiry-dialog'
import { QuoteCard } from '@/components/service-bridge/quote-card'
import type { Workbench } from '@/hooks/use-workbench'
import { buildQuoteAuditReport } from '@/lib/provenance'
import type { SiteInput } from '@/lib/agent-network'
import { formatMoney, hasMixedCurrencies, requestLineLabel, singleComparableCurrency, type QuoteParams, type SiteQuote } from '@/lib/quote'
import { useLocale } from '@/src/i18n/locale-provider'

const NO_VALUE = '—'

export function QuotesTab({ workbench }: { workbench: Workbench }) {
  const { t } = useLocale()
  const [inquirySiteKey, setInquirySiteKey] = useState<string | null>(null)

  if (workbench.sites.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('quotes.empty')}</p>
  }

  const quoteBySite = new Map(workbench.quotes.map((quote) => [quote.siteKey, quote]))
  const comparableCurrency = singleComparableCurrency(workbench.quotes)
  const mixedCurrencies = hasMixedCurrencies(workbench.quotes)
  const ranked = comparableCurrency
    ? [...workbench.sites].sort(
        (a, b) =>
          currencyTotal(quoteBySite.get(a.siteKey), comparableCurrency) -
          currencyTotal(quoteBySite.get(b.siteKey), comparableCurrency),
      )
    : [...workbench.sites]
  const inquirySite = ranked.find((site) => site.siteKey === inquirySiteKey) ?? null
  const inquiryQuote = inquirySite ? quoteBySite.get(inquirySite.siteKey) : undefined
  const auditJson = JSON.stringify(
    buildQuoteAuditReport({ sites: ranked, quoteBySite, params: workbench.params, requestText: workbench.request }),
    null,
    2,
  )

  function handleDownloadAudit() {
    const blob = new Blob([auditJson], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'servicebridge-quote-audit.json'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-5">
      {workbench.lineIds.length === 0 ? (
        <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">
          {t('errors.needQuantity')}
        </p>
      ) : null}
      {mixedCurrencies ? (
        <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">
          {t('quotes.mixedCurrencies')}
        </p>
      ) : null}
      <ComparisonTable sites={ranked} quoteBySite={quoteBySite} params={workbench.params} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <CopyButton text={auditJson} label={t('quotes.copyAudit')} />
        <Button type="button" variant="outline" size="sm" onClick={handleDownloadAudit}>
          {t('quotes.downloadAudit')}
        </Button>
      </div>
      {ranked.map((site) => (
        <QuoteCard
          key={site.siteKey}
          extract={site.extract}
          quote={quoteBySite.get(site.siteKey)}
          params={workbench.params}
          siteMatches={workbench.matches[site.siteKey] ?? {}}
          onMatchChange={(lineId, patch) => workbench.updateMatch(site.siteKey, lineId, patch)}
          onPrepareInquiry={() => setInquirySiteKey(site.siteKey)}
        />
      ))}
      {inquirySite && inquiryQuote ? (
        <InquiryDialog
          open
          onOpenChange={(open) => {
            if (!open) setInquirySiteKey(null)
          }}
          site={inquirySite}
          quote={inquiryQuote}
          language={workbench.language}
          privateNote={workbench.privateNote}
        />
      ) : null}
    </div>
  )
}

function ComparisonTable({
  sites,
  quoteBySite,
  params,
}: {
  sites: SiteInput[]
  quoteBySite: Map<string, SiteQuote>
  params: QuoteParams
}) {
  const { t, locale } = useLocale()
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[32rem] text-left text-sm">
        <caption className="border-b px-3 py-2 text-left font-medium">{t('quotes.tableCaption')}</caption>
        <thead className="bg-muted text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">{t('quotes.colBusiness')}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t('quotes.colTotal')}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t('quotes.colLines')}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t('quotes.colMissing')}</th>
          </tr>
        </thead>
        <tbody>
          {sites.map((site) => {
            const quote = quoteBySite.get(site.siteKey)
            const totals = Object.entries(quote?.totals ?? {}).map(([currency, amount]) =>
              formatMoney(amount, currency, locale),
            )
            const missing = quote?.missing
              .map((lineId) => requestLineLabel(lineId, params[lineId], t))
              .join(', ')
            return (
              <tr key={site.siteKey} className="border-t">
                <td className="px-3 py-2 font-medium">{site.extract.businessName}</td>
                <td className="px-3 py-2 font-mono tabular-nums">{totals.join(' + ') || NO_VALUE}</td>
                <td className="px-3 py-2">{quote?.lines.length ?? 0}</td>
                <td className="px-3 py-2 text-muted-foreground">{missing || t('quotes.none')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function currencyTotal(quote: SiteQuote | undefined, currency: string): number {
  const value = quote?.totals[currency]
  return typeof value === 'number' ? value : Number.POSITIVE_INFINITY
}
