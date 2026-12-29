import { cleanText, decodeEntities } from '@/lib/html-extract'

/** Ordered from most to least specific to pricing, services, and contact information. */
const SUBPAGE_KEYWORDS = [
  'cennik',
  'pricing',
  'prices',
  'rates',
  'fees',
  'plans',
  'packages',
  'pakiet',
  'tarifs',
  'preise',
  'precios',
  'prezzi',
  'oferta',
  'uslugi',
  'services',
  'menu',
  'wynajem',
  'kontakt',
  'contact',
] as const

const MAX_SUBPAGES = 4
const MAX_ANCHORS = 400
const ANCHOR_PATTERN = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi
const HREF_PATTERN = /\bhref\s*=\s*["']([^"']*)["']/i
const NON_PAGE_EXTENSION = /\.(pdf|jpe?g|png|gif|webp|svg|ico|zip|docx?|xlsx?|csv|css|js|json|xml|mp3|mp4)$/i
const LOC_PATTERN = /<loc\b[^>]*>([\s\S]*?)<\/loc\s*>/gi
const LOCALE_PREFIX = /^\/([a-z]{2})(?:\/|$)/i

/** Selects same-origin links from the landing page that most likely lead to prices, services, or contact details. */
export function selectSubpageUrls(html: string, pageUrl: URL, limit = MAX_SUBPAGES): URL[] {
  const candidates = new Map<string, { url: URL; score: number }>()

  for (const anchor of [...html.matchAll(ANCHOR_PATTERN)].slice(0, MAX_ANCHORS)) {
    const href = anchor[1].match(HREF_PATTERN)?.[1]
    const url = href ? resolveSamePage(decodeEntities(href), pageUrl) : null
    if (!url) continue

    const linkText = cleanText(anchor[2].replace(/<[^>]+>/g, ' '))
    const score = keywordScore(`${safeDecode(url.pathname)} ${linkText}`)
    if (score === 0) continue

    const key = url.toString()
    const existing = candidates.get(key)
    if (!existing || score > existing.score) candidates.set(key, { url, score })
  }

  return [...candidates.values()]
    .sort((a, b) => b.score - a.score || a.url.pathname.length - b.url.pathname.length)
    .slice(0, limit)
    .map((candidate) => candidate.url)
}

function resolveSamePage(href: string, pageUrl: URL): URL | null {
  let url: URL
  try {
    url = new URL(href, pageUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.origin !== pageUrl.origin) return null
  url.hash = ''
  if (url.pathname === pageUrl.pathname && url.search === pageUrl.search) return null
  if (NON_PAGE_EXTENSION.test(url.pathname)) return null
  return url
}

function keywordScore(text: string): number {
  const folded = foldForMatching(text)
  return SUBPAGE_KEYWORDS.reduce(
    (score, keyword, index) => (folded.includes(keyword) ? score + (SUBPAGE_KEYWORDS.length - index) : score),
    0,
  )
}

/** Removes Polish diacritics so "usługi" matches the "uslugi" keyword. */
function foldForMatching(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLowerCase()
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Selects same-origin pricing, service, or contact URLs from a sitemap.xml document, preferring the landing page's locale. */
export function selectSitemapUrls(xml: string, pageUrl: URL, limit = MAX_SUBPAGES): URL[] {
  const candidates = new Map<string, { url: URL; score: number; sameLocale: boolean }>()
  const pageLocale = localeOf(pageUrl.pathname)
  for (const match of [...xml.matchAll(LOC_PATTERN)].slice(0, MAX_ANCHORS)) {
    const raw = cleanText(decodeEntities(match[1]))
    const url = raw ? resolveSamePage(raw, pageUrl) : null
    if (!url) continue
    const score = keywordScore(safeDecode(url.pathname))
    if (score === 0) continue
    const sameLocale = localeOf(url.pathname) === pageLocale
    const key = url.toString()
    const existing = candidates.get(key)
    if (!existing || score > existing.score) candidates.set(key, { url, score, sameLocale })
  }
  return [...candidates.values()]
    .sort((a, b) => Number(b.sameLocale) - Number(a.sameLocale) || b.score - a.score || a.url.pathname.length - b.url.pathname.length)
    .slice(0, limit)
    .map((candidate) => candidate.url)
}

function localeOf(pathname: string): string {
  return pathname.match(LOCALE_PREFIX)?.[1]?.toLowerCase() ?? ''
}
