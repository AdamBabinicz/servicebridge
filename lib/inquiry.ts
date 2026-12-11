import { formatMoney, formatQuantity, type SiteQuote } from '@/lib/quote'
import type { Language } from '@/src/i18n/config'
import { createTranslator, translateMessage } from '@/src/i18n/translate'

export type InquiryInput = {
  language: Language
  businessName: string
  sourceUrl: string
  contactEmail: string | null
  quote: SiteQuote
  privateNote: string
  includePrivateNote: boolean
}

export type InquiryDraft = {
  to: string | null
  subject: string
  body: string
}

/** Builds a customer message from the requested lines, their units and verbatim citations. The comparison prompt is never copied in. */
export function buildInquiryDraft(input: InquiryInput): InquiryDraft {
  const { t } = createTranslator(input.language, { plainText: true })
  const lines = input.quote.lines.map((line) =>
    t('inquiry.line', {
      name: line.offerName || t('offer.unnamed'),
      quantity: formatQuantity(line, t),
      price: formatMoney(line.unitPrice, line.currency, input.language),
      subtotal: formatMoney(line.subtotal, line.currency, input.language),
      source: translateMessage(t, line.provenance.locator),
      assumed: line.comparable ? '' : t('inquiry.unitMismatchSuffix'),
    }),
  )
  const totals = Object.entries(input.quote.totals).map(([currency, amount]) =>
    formatMoney(amount, currency, input.language),
  )
  const privateNote = input.privateNote.trim()

  const sections = [
    t('inquiry.hello', { business: input.businessName }),
    t('inquiry.intro'),
    lines.length > 0 ? lines.join('\n') : t('inquiry.noRates'),
    totals.length > 0 ? t('inquiry.estimate', { total: totals.join(', ') }) : null,
    t('inquiry.quoted', { url: input.sourceUrl }),
    t('inquiry.close'),
    input.includePrivateNote && privateNote ? `${t('inquiry.additional')}\n${privateNote}` : null,
    t('inquiry.thanks'),
  ]

  return {
    to: input.contactEmail,
    subject: t('inquiry.subject'),
    body: sections.filter((section): section is string => Boolean(section)).join('\n\n'),
  }
}

export function buildMailtoHref(draft: InquiryDraft): string | null {
  if (!draft.to) return null
  return `mailto:${encodeURIComponent(draft.to)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`
}
