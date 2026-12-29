import type {
  OfferUnit,
  RobotsDecision,
  SiteContacts,
  SiteExcerpt,
  SiteExtract,
  SiteOffer,
} from '@/lib/types'
import { message, type Message } from '@/src/i18n/message'

const MAX_TEXT_OFFERS = 30
const MAX_EXCERPTS = 40
const MAX_LINKS = 25
const MAX_JSON_NODES = 4000

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  euro: '€',
  pound: '£',
  yen: '¥',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
}

const PRICE_SUFFIX_PATTERN =
  /(\d{1,3}(?:[\s\u00a0.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*((?:zł|pln|eur|usd|gbp|chf|cad|aud|jpy|sek|nok|dkk|czk)(?![a-zA-Z\p{L}])|[€$£¥])/iu

const PRICE_PREFIX_PATTERN =
  /(?:\b(us\$|ca\$|au\$|a\$|(?:usd|eur|pln|gbp|chf|cad|aud|jpy|sek|nok|dkk|czk)\b)|([\$€£¥]))\s*(\d{1,3}(?:[\s\u00a0.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i

function matchPrice(line: string): { amountRaw: string; currencyRaw: string; index: number } | null {
  const suffix = line.match(PRICE_SUFFIX_PATTERN)
  const prefix = line.match(PRICE_PREFIX_PATTERN)
  const sIdx = suffix?.index ?? Number.POSITIVE_INFINITY
  const pIdx = prefix?.index ?? Number.POSITIVE_INFINITY
  if (sIdx === Number.POSITIVE_INFINITY && pIdx === Number.POSITIVE_INFINITY) return null
  if (sIdx <= pIdx && suffix && suffix.index !== undefined) {
    return { amountRaw: suffix[1], currencyRaw: suffix[2], index: suffix.index }
  }
  if (prefix && prefix.index !== undefined) {
    return { amountRaw: prefix[3], currencyRaw: prefix[1] || prefix[2], index: prefix.index }
  }
  return null
}

const EXCERPT_PATTERN =
  /(zł|pln|eur|€|usd|\$|gbp|£|chf|cad|aud|jpy|¥|sek|nok|dkk|czk|audit|consult|rate|fee|hour|session|project|service|quote|estimate|tarif|preis|dywan|wykład|wyklad|tapic|sof|kanap|narożn|narozn|mebl|kostk|płyt|plyt|pranie|czyszcz|carpet|rug|upholster|sofa|cleaning|price|room|tune|cena|ceny|m²|m2)/i

const UNIT_M2 = /((?<![a-zA-Z\p{L}])(?:m²|m2|mkw|m\.\s?kw\.?)|\bsq\.?\s*(?:m|met(?:er|re)s?)\b|\bsquare\s+met(?:er|re)s?\b|\bmetr(?:a|y|ów|ow)?\s*(?:kw\.?|kwadratow\w*))/iu
const UNIT_KM = /(\bkm\b|\/\s?km\b|za\s+km\b|per\s+km\b|kilometr)/i
const UNIT_HOUR = /(\/\s?h\b|\/\s?hr\b|\/\s?godz|za\s+godz|\bgodz|godzin|per\s+(?:hour|hr)\b|\/\s?hour|\bhourly\b|\bhours?\b)/i
const UNIT_ITEM =
  /(szt\.?|sztuk|\bkrzesł|\bpcs\b|\bpieces?\b|za\s+(sztuk|miejsc|fotel|sof|kanap|element|posadz|imprez|pakiet)|\/\s?szt|\/\s?(item|room|step|stair|bike|session|visit|project|audit|report|event|imprez[aęe]?|package|pakiet|booking)\b|per\s+(item|piece|seat|unit|room|step|stair|bike|service|session|visit|project|audit|report|event|package|booking))/i

/** UN/CEFACT unit codes, as used by schema.org unitCode. */
const UNIT_CODES: Partial<Record<string, OfferUnit>> = {
  MTK: 'm2',
  HUR: 'hour',
  KMT: 'km',
  H87: 'item',
  C62: 'item',
  EA: 'item',
  E48: 'item',
}

const HEADER_MAX_LENGTH = 60
const HEADER_LOOKBACK = 4

export type ExtractInput = {
  html: string
  sourceUrl: string
  robots: RobotsDecision
  fetchedAt: string
}

export function extractSiteFromHtml({ html, sourceUrl, robots, fetchedAt }: ExtractInput): SiteExtract {
  const warnings: Message[] = []

  const title = cleanText(matchFirst(html, /<title[^>]*>([\s\S]*?)<\/title>/i))
  const description = cleanText(readMetaDescription(html))
  const structured = readStructuredData(html)
  const jsonLdName = findFirstString(structured, 'name')
  const fallbackTitle = cleanText(title.split(/\s[-|–]\s/)[0]).replace(/[\s:|–—-]+$/u, '').trim()
  const businessName = jsonLdName ? cleanText(jsonLdName) : (fallbackTitle || sourceUrl)

  const visibleLines = htmlToLines(stripNonContent(html))
  if (visibleLines.length < 3) {
    warnings.push(message('warning.clientRendered'))
  }

  const structuredOffers = collectStructuredOffers(structured, sourceUrl)
  const structuredPriceKeys = new Set(structuredOffers.map((offer) => `${offer.price}|${offer.currency}|${offer.unit}`))
  const textOffers = collectTextOffers(visibleLines, sourceUrl, (line) => message('locator.textLine', { line }))
    .filter((offer) => !structuredPriceKeys.has(`${offer.price}|${offer.currency}|${offer.unit}`))
  const offers = [...structuredOffers, ...textOffers]
  const uniqueOffers = dedupeOffers(offers).slice(0, 60).map((offer, index) => ({
    ...offer,
    id: `O${index + 1}`,
  }))

  if (uniqueOffers.length === 0) {
    warnings.push(message('warning.noPrices'))
  }

  const excerpts = collectExcerpts(visibleLines, description, sourceUrl)
  const contacts = collectContacts(html, visibleLines, description, structured)

  return {
    sourceUrl,
    businessName,
    title,
    description,
    fetchedAt,
    robots,
    contacts,
    offers: uniqueOffers,
    excerpts,
    warnings,
  }
}

const MAX_MERGED_OFFERS = 60
const MAX_MERGED_EXCERPTS = 120
const MAX_MERGED_EMAILS = 10
const MAX_MERGED_PHONES = 10

/** Combines the landing page with same-origin subpages. Every offer and excerpt keeps the URL it was read from. */
export function mergeSiteExtracts(landing: SiteExtract, subpages: SiteExtract[]): SiteExtract {
  if (subpages.length === 0) return landing
  const sites = [landing, ...subpages]

  const offers = dedupeOffers(sites.flatMap((site) => site.offers.map(toOfferDraft)))
    .slice(0, MAX_MERGED_OFFERS)
    .map((offer, index) => ({ ...offer, id: `O${index + 1}` }))

  const excerpts = dedupeExcerpts(sites.flatMap((site) => site.excerpts))
    .slice(0, MAX_MERGED_EXCERPTS)
    .map((excerpt, index) => ({ ...excerpt, id: `L${index}` }))

  const contacts: SiteContacts = {
    emails: unique(sites.flatMap((site) => site.contacts.emails)).slice(0, MAX_MERGED_EMAILS),
    phones: dedupePhones(sites.flatMap((site) => site.contacts.phones), MAX_MERGED_PHONES),
    links: unique(sites.flatMap((site) => site.contacts.links)).slice(0, MAX_LINKS),
  }

  const warnings = landing.warnings.filter((warning) => offers.length === 0 || warning.key !== 'warning.noPrices')

  return { ...landing, offers, excerpts, contacts, warnings }
}

function toOfferDraft(offer: SiteOffer): Omit<SiteOffer, 'id'> {
  return {
    name: offer.name,
    price: offer.price,
    currency: offer.currency,
    unit: offer.unit,
    provenance: offer.provenance,
  }
}

function dedupeExcerpts(excerpts: SiteExcerpt[]): SiteExcerpt[] {
  const seen = new Set<string>()
  return excerpts.filter((excerpt) => {
    const key = excerpt.text.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}

export function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1].toLowerCase() === 'x'
      const code = isHex ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match
  })
}

export function cleanText(input: string): string {
  return decodeEntities(input).replace(/\s+/g, ' ').trim()
}

export function parseAmount(raw: string): number | null {
  let value = raw.replace(/\s/g, '')
  const lastComma = value.lastIndexOf(',')
  const lastDot = value.lastIndexOf('.')

  if (lastComma !== -1 && lastDot !== -1) {
    value = lastComma > lastDot ? value.replace(/\./g, '').replace(',', '.') : value.replace(/,/g, '')
  } else if (lastComma !== -1) {
    value = /,\d{3}$/.test(value) ? value.replace(/,/g, '') : value.replace(',', '.')
  } else if (lastDot !== -1 && /\.\d{3}$/.test(value)) {
    value = value.replace(/\./g, '')
  }

  const amount = Number(value)
  return Number.isFinite(amount) && amount > 0 ? amount : null
}

export function normalizeCurrency(raw: string): string {
  const value = raw.trim().toLowerCase()
  if (value === 'zł' || value === 'zl' || value === 'pln') return 'PLN'
  if (value === '€' || value === 'eur') return 'EUR'
  if (value === '$' || value === 'us$' || value === 'usd') return 'USD'
  if (value === '£' || value === 'gbp') return 'GBP'
  if (value === 'chf') return 'CHF'
  if (value === 'ca$' || value === 'cad') return 'CAD'
  if (value === 'au$' || value === 'a$' || value === 'aud') return 'AUD'
  if (value === '¥' || value === 'jpy') return 'JPY'
  return raw.trim().toUpperCase() || 'UNKNOWN'
}

export function inferUnit(text: string): OfferUnit {
  if (UNIT_M2.test(text)) return 'm2'
  if (UNIT_KM.test(text)) return 'km'
  if (UNIT_HOUR.test(text)) return 'hour'
  if (UNIT_ITEM.test(text)) return 'item'
  return 'unspecified'
}

function matchFirst(input: string, pattern: RegExp): string {
  return input.match(pattern)?.[1] ?? ''
}

function readMetaDescription(html: string): string {
  const tag = html.match(/<meta\b[^>]*name=["']description["'][^>]*>/i)?.[0] ?? ''
  return tag.match(/content=["']([^"']*)["']/i)?.[1] ?? ''
}

function stripNonContent(html: string): string {
  return html
    .replace(/<head\b[\s\S]*?<\/head>/gi, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|select)\b[\s\S]*?<\/\1\s*>/gi, ' ')
}

function htmlToLines(html: string): string[] {
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?t[dh]\b[^>]*>/gi, ' | ')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|section|article|header|main|dt|dd|table|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')

  const lines: string[] = []
  for (const raw of decodeEntities(withBreaks).split('\n')) {
    const line = raw.replace(/\s+/g, ' ').replace(/(\|\s*)+/g, '| ').trim().replace(/^\|\s*|\s*\|$/g, '').trim()
    if (line.length < 2 || lines[lines.length - 1] === line) continue
    lines.push(line)
  }
  return lines.slice(0, 2000)
}

function readStructuredData(html: string): unknown[] {
  const blocks = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  const documents: unknown[] = []
  for (const block of blocks) {
    try {
      documents.push(JSON.parse(block[1]))
    } catch {
      // Malformed structured data is ignored; visible text may still provide rates.
    }
  }
  return documents
}

function findFirstString(documents: unknown[], key: string): string {
  let found = ''
  walk(documents, (node) => {
    if (!found && typeof node[key] === 'string') {
      found = node[key] as string
    }
  })
  return found
}

function walk(value: unknown, visit: (node: Record<string, unknown>) => void, budget = { count: 0 }): void {
  if (budget.count++ > MAX_JSON_NODES) return
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit, budget)
    return
  }
  if (value && typeof value === 'object') {
    const node = value as Record<string, unknown>
    visit(node)
    for (const child of Object.values(node)) walk(child, visit, budget)
  }
}

function collectStructuredOffers(documents: unknown[], sourceUrl: string): Omit<SiteOffer, 'id'>[] {
  const offers: Omit<SiteOffer, 'id'>[] = []

  walk(documents, (node) => {
    if (!isOfferNode(node)) return

    const spec = firstRecord(node.priceSpecification)
    const price = parseAmount(
      scalar(node.price) ||
        scalar(node.lowPrice) ||
        scalar(spec.price) ||
        scalar(spec.minPrice) ||
        scalar(spec.maxPrice),
    )
    if (price === null) return

    const item = node.itemOffered && typeof node.itemOffered === 'object'
      ? (node.itemOffered as Record<string, unknown>)
      : {}
    const name = cleanText(scalar(item.name) || scalar(node.name))
    const description = cleanText(scalar(item.description) || scalar(node.description))
    const unitCode = scalar(node.unitCode) || scalar(spec.unitCode)
    const unitText = scalar(node.unitText) || scalar(spec.unitText)
    const unit = UNIT_CODES[unitCode.trim().toUpperCase()] ?? inferUnit([unitText, name, description].join(' '))

    offers.push({
      name,
      price,
      currency: normalizeCurrency(scalar(node.priceCurrency) || scalar(spec.priceCurrency)),
      unit,
      provenance: {
        sourceUrl,
        locator: message('locator.jsonLd', { name }),
        verbatim: JSON.stringify(node).slice(0, 600),
      },
    })
  })

  return offers
}

const OFFER_TYPES = ['Offer', 'AggregateOffer']

function isOfferNode(node: Record<string, unknown>): boolean {
  const type = node['@type']
  const types: unknown[] = Array.isArray(type) ? type : [type]
  return types.some((value) => typeof value === 'string' && OFFER_TYPES.includes(value))
}

function firstRecord(value: unknown): Record<string, unknown> {
  const candidate = Array.isArray(value) ? value.find((item) => typeof item === 'object' && item !== null) : value
  return candidate && typeof candidate === 'object' ? (candidate as Record<string, unknown>) : {}
}

function scalar(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function collectTextOffers(
  lines: string[],
  sourceUrl: string,
  describeLine: (line: number) => Message,
): Omit<SiteOffer, 'id'>[] {
  const offers: Omit<SiteOffer, 'id'>[] = []

  lines.forEach((line, index) => {
    if (offers.length >= MAX_TEXT_OFFERS) return
    if (NON_OFFER_LINE.test(line)) return
    const match = matchPrice(line)
    if (!match) return

    const price = parseAmount(match.amountRaw)
    if (price === null) return

    offers.push({
      name: offerNameFor(lines, index, match.index),
      price,
      currency: normalizeCurrency(match.currencyRaw),
      unit: textUnit(lines, index),
      provenance: {
        sourceUrl,
        locator: describeLine(index + 1),
        verbatim: line,
      },
    })
  })

  return offers
}

/** The line's own unit, else the nearest short header above it (for example a table heading such as "Cena za m²"). */
function textUnit(lines: string[], index: number): OfferUnit {
  const ownUnit = inferUnit(lines[index])
  if (ownUnit !== 'unspecified') return ownUnit
  for (let previous = index - 1; previous >= Math.max(0, index - HEADER_LOOKBACK); previous--) {
    const candidate = lines[previous]
    if (candidate.length > HEADER_MAX_LENGTH || matchPrice(candidate) !== null) continue
    const headerUnit = inferUnit(candidate)
    if (headerUnit !== 'unspecified') return headerUnit
  }
  return 'unspecified'
}

const EMPTY_OFFER_PREFIX = /^(?:(?:cena|ceny|price|prices|rate|rates|fee|fees|cost|tarif|preis)\s*:?\s*)?(?:od|ab|desde|from|starting\s+at|min\.?)?$/i
const NON_OFFER_LINE = /(?:\bzadat(?:ek|ku|kiem|kow\w*)\b|\bzaliczk[a\u0105\u0119i]\b|\bkaucj[a\u0105\u0119i]\b|\bwymaga\s+wp\u0142at|\bop\u0142at[ay]\s+rezerwacyjn|\bdeposit\b|\bdown\s*payment\b|\bsecurity\s+deposit\b|\bcancellation\s+fee\b|\bno-?show\s+fee\b)/i

/** Text before the price on the same line, else a preceding plain label, else the whole line. */
function offerNameFor(lines: string[], index: number, priceStart: number): string {
  const line = lines[index]
  const before = line
    .slice(0, priceStart)
    .replace(/\s+\d+(?:[.,]\d{1,2})?\s*[-\u2013\u2014]\s*$/, '')
    .replace(/[\s|:\u2013\u2014\-\u00b7\u2022(\[{]+$/u, '')
    .trim()
  if (before.length >= 2 && !EMPTY_OFFER_PREFIX.test(before)) return before.slice(0, 160)
  for (let prev = index - 1; prev >= Math.max(0, index - HEADER_LOOKBACK); prev--) {
    const candidate = lines[prev]
    if (
      candidate &&
      candidate.length <= HEADER_MAX_LENGTH &&
      matchPrice(candidate) === null &&
      inferUnit(candidate) === 'unspecified' &&
      !/[.!?]$/.test(candidate)
    ) {
      return candidate.slice(0, 160)
    }
  }
  return line.slice(0, 160)
}

const RENDERED_MIN_VISIBLE_CHARS = 500

/** The static HTML is too thin to trust on its own: little visible text, or JSON-LD offers that state no unit. */
export function needsRenderedFallback(html: string): boolean {
  const visibleLength = htmlToLines(stripNonContent(html)).join(' ').length
  if (visibleLength < RENDERED_MIN_VISIBLE_CHARS) return true
  return collectStructuredOffers(readStructuredData(html), '').some((offer) => offer.unit === 'unspecified')
}

/**
 * Adds the priced lines of a rendered page. Units fill offers the static HTML left unstated when the names match,
 * and rendered lines with no static counterpart are appended. Every offer keeps the text it was read from.
 */
export function mergeRenderedText(site: SiteExtract, markdown: string): SiteExtract {
  const renderedOffers = collectTextOffers(markdownToLines(markdown), site.sourceUrl, (line) =>
    message('locator.renderedLine', { line }),
  )
  if (renderedOffers.length === 0) return site

  const enriched = site.offers.map((offer) => {
    const match =
      offer.unit === 'unspecified'
        ? renderedOffers.find((rendered) => rendered.unit !== 'unspecified' && isSameOffer(rendered, offer))
        : undefined
    return match ? { ...toOfferDraft(offer), unit: match.unit, provenance: match.provenance } : toOfferDraft(offer)
  })
  const structuredOffers = enriched.filter((offer) => offer.provenance.locator.key === 'locator.jsonLd')
  const structuredPriceKeys = new Set(structuredOffers.map((offer) => `${offer.price}|${offer.currency}|${offer.unit}`))
  const structuredPriceCurrencies = new Set(structuredOffers.map((offer) => `${offer.price}|${offer.currency}`))
  const unmatched = renderedOffers.filter((rendered) => {
    if (site.offers.some((offer) => isSameOffer(rendered, offer))) return false
    if (structuredPriceKeys.has(`${rendered.price}|${rendered.currency}|${rendered.unit}`)) return false
    const hasOwnUnit = inferUnit(rendered.provenance.verbatim) !== 'unspecified'
    if (!hasOwnUnit && structuredPriceCurrencies.has(`${rendered.price}|${rendered.currency}`)) return false
    return true
  })

  const offers = dedupeOffers([...enriched, ...unmatched])
    .slice(0, MAX_MERGED_OFFERS)
    .map((offer, index) => ({ ...offer, id: `O${index + 1}` }))
  const warnings = site.warnings.filter(
    (warning) => warning.key !== 'warning.clientRendered' && warning.key !== 'warning.noPrices',
  )

  return { ...site, offers, warnings, renderedFallback: true }
}

const PRICE_LABEL = /^(?:(?:cena|ceny|price|prices|rate|rates|fee|fees|cost|tarif|preis)\s*:?\s*(?:od|ab|desde|from|min\.?)?|(?:od|ab|desde|from|starting\s+at|min\.?))\s*:?\s+/i

/** Plain lines from rendered Markdown. A price line that opens with a "Cena:od" label takes the nearest heading as its service name. */
function markdownToLines(markdown: string): string[] {
  const lines: string[] = []
  let heading = ''
  for (const raw of markdown.split('\n')) {
    const line = plainMarkdownLine(raw)
    if (/^\s*#{1,6}\s/.test(raw)) heading = line
    const priceMatch = matchPrice(line)
    const label = priceMatch ? PRICE_LABEL.exec(line) : null
    const normalized =
      label && priceMatch && label[0].length === priceMatch.index && heading
        ? `${heading} | ${line.slice(label[0].length)}`
        : line
    if (normalized.length < 2 || /^[-:| ]+$/.test(normalized) || lines[lines.length - 1] === normalized) continue
    lines.push(normalized)
  }
  return lines.slice(0, 2000)
}

function plainMarkdownLine(raw: string): string {
  return cleanText(
    raw
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*(?:[-*+\u2022\u00b7\u2013\u25aa\u25e6\u25b8]|\d+[.)])\s+/, '')
      .replace(/[*_`]+/g, '')
      .replace(/\|/g, ' | '),
  ).replace(/^\|\s*|\s*\|$/g, '')
}

function isSameOffer(
  a: Pick<SiteOffer, 'name' | 'price' | 'currency'>,
  b: Pick<SiteOffer, 'name' | 'price' | 'currency'>,
): boolean {
  if (a.price !== b.price || a.currency !== b.currency) return false
  const left = comparableName(a.name)
  const right = comparableName(b.name)
  return left.length >= 4 && right.length >= 4 && (left.includes(right) || right.includes(left))
}

function comparableName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function dedupeOffers(offers: Omit<SiteOffer, 'id'>[]): Omit<SiteOffer, 'id'>[] {
  const seen = new Set<string>()
  return offers.filter((offer) => {
    const key = `${offer.name.toLowerCase()}|${offer.price}|${offer.currency}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function collectExcerpts(lines: string[], description: string, sourceUrl: string): SiteExcerpt[] {
  const excerpts: SiteExcerpt[] = []
  if (description) {
    excerpts.push({ id: 'L0', text: description, locator: message('locator.metaDescription'), sourceUrl })
  }
  lines.forEach((line, index) => {
    if (excerpts.length >= MAX_EXCERPTS || !EXCERPT_PATTERN.test(line)) return
    excerpts.push({
      id: `L${excerpts.length + 1}`,
      text: line.slice(0, 300),
      locator: message('locator.textLine', { line: index + 1 }),
      sourceUrl,
    })
  })
  return excerpts
}

function collectContacts(
  html: string,
  lines: string[],
  description: string,
  structured: unknown[],
): SiteContacts {
  const emails = new Set<string>()
  const phones = new Set<string>()
  const links = new Set<string>()

  for (const match of html.matchAll(/href=["']mailto:([^"'?]+)/gi)) emails.add(decodeEntities(match[1]).trim())
  for (const match of html.matchAll(/href=["']tel:([^"']+)/gi)) phones.add(decodeEntities(match[1]).replace(/^\/+/, '').trim())
  const bodyForLinks = html
    .replace(/<head\b[\s\S]*?<\/head>/gi, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  for (const match of bodyForLinks.matchAll(/<a\b[^>]*\bhref=["'](https?:\/\/[^"'#\s]+)/gi)) {
    if (links.size >= MAX_LINKS) break
    const candidate = decodeEntities(match[1])
    if (isPlausibleContactLink(candidate)) links.add(candidate)
  }

  const textSources = [...lines, description]
  walk(structured, (node) => {
    const email = scalar(node.email)
    const telephone = scalar(node.telephone)
    if (email) emails.add(email)
    if (telephone) phones.add(telephone)
  })

  for (const source of textSources) {
    for (const match of source.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
      emails.add(match[0])
    }
    for (const match of source.matchAll(/(?<!\w)\+\d(?:[ ()-]{0,2}\d){8,14}(?!\d)|(?:\(\d{3}\)\s*|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b|\b\d{3}[\s-]\d{3}[\s-]\d{3}\b|\b\d{9}\b/g)) {
      phones.add(match[0])
    }
  }

  return {
    emails: [...emails].filter(isPlausibleEmail).slice(0, 10),
    phones: dedupePhones(phones),
    links: [...links].slice(0, MAX_LINKS),
  }
}

type PhoneEntry = { value: string; canonical: string; international: boolean }

function phoneScore(entry: PhoneEntry): number {
  const intlScore = entry.value.startsWith('+') ? 2 : entry.international ? 1 : 0
  const formattedScore = /[\s()-]/.test(entry.value) ? 1 : 0
  return intlScore * 10 + formattedScore
}

function isSamePhone(a: PhoneEntry, b: PhoneEntry): boolean {
  if (a.canonical === b.canonical) return true
  if (a.international === b.international) return false
  const intl = a.international ? a : b
  const local = (a.international ? b : a).canonical.replace(/^0(?=\d{6,})/, '')
  const prefixLen = intl.canonical.length - local.length
  return local.length >= 7 && prefixLen >= 1 && prefixLen <= 3 && intl.canonical.endsWith(local)
}

function dedupePhones(values: Iterable<string>, max = MAX_MERGED_PHONES): string[] {
  const entries: PhoneEntry[] = []
  for (const raw of values) {
    const value = raw.replace(/^\/+/, '').trim()
    const digits = value.replace(/\D/g, '')
    const international = /^(?:\+|00)/.test(value)
    const canonical = value.startsWith('00') ? digits.slice(2) : digits
    if (canonical.length < 7) continue
    const candidate: PhoneEntry = { value, canonical, international }
    const existingIndex = entries.findIndex((entry) => isSamePhone(entry, candidate))
    if (existingIndex === -1) {
      entries.push(candidate)
    } else if (phoneScore(candidate) > phoneScore(entries[existingIndex])) {
      entries[existingIndex] = candidate
    }
  }
  return entries.map((entry) => entry.value).slice(0, max)
}

function isPlausibleEmail(value: string): boolean {
  return !/\.(png|jpe?g|svg|webp|gif|js|css)$/i.test(value) && !/(example\.|sentry|@2x)/i.test(value)
}

function isPlausibleContactLink(value: string): boolean {
  if (/\.(css|js|mjs|woff2?|ttf|eot|png|jpe?g|svg|webp|gif|ico)(?:\?|$)/i.test(value)) return false
  try {
    const host = new URL(value).hostname.toLowerCase()
    if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') return false
    return true
  } catch {
    return false
  }
}
