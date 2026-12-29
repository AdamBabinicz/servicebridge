import { NextResponse } from 'next/server'
import { decodeBody, FetchFailedError, fetchPublic, type PublicResponse } from '@/lib/public-fetch'
import { extractSiteFromHtml, mergeRenderedText, mergeSiteExtracts, needsRenderedFallback } from '@/lib/html-extract'
import { fetchRenderedText } from '@/lib/rendered-fallback'
import { checkRobots } from '@/lib/robots'
import { consumeRateLimit } from '@/lib/rate-limit'
import { normalizeHostname, parsePublicUrl, UnsafeTargetError } from '@/lib/ssrf'
import { selectSitemapUrls, selectSubpageUrls } from '@/lib/subpage-links'
import type { FetchSiteResponse, RobotsDecision, SiteExtract } from '@/lib/types'
import { message } from '@/src/i18n/message'

export const runtime = 'nodejs'

const MAX_URL_LENGTH = 2048
const MAX_PASTED_HTML_LENGTH = 300_000
const MAX_PAGE_BYTES = 2 * 1024 * 1024
const PAGE_TIMEOUT_MS = 10_000
const PAGE_ACCEPT = 'text/html,application/xhtml+xml;q=0.9,text/plain;q=0.5'
const EXTRACTABLE_TYPE = /text\/html|application\/xhtml\+xml|text\/plain/i
const SITEMAP_TIMEOUT_MS = 4_000
const SITEMAP_MAX_BYTES = 512 * 1024
const MAX_SITEMAP_SUBPAGES = 2
const SITEMAP_ACCEPT = 'application/xml,text/xml;q=0.9,text/plain;q=0.5'

type ParsedRequest = { kind: 'url'; url: string } | { kind: 'html'; html: string; label: string }

class RobotsDisallowedError extends Error {
  constructor(readonly decision: RobotsDecision) {
    super('Blocked by robots.txt')
    this.name = 'RobotsDisallowedError'
  }
}

type FailureOptions = {
  robots?: RobotsDecision
  detail?: Record<string, string | number>
  headers?: Record<string, string>
}

export async function POST(request: Request): Promise<Response> {
  const clientKey = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous'
  const parsed = await parseBody(request)
  if (!parsed) {
    const limit = consumeRateLimit(`invalid:${clientKey}`, Date.now(), 60)
    if (!limit.allowed) {
      return failure(429, 'rate_limited', { headers: { 'retry-after': String(limit.retryAfterSeconds) } })
    }
    return failure(400, 'invalid_body')
  }

  if (parsed.kind === 'html') {
    const limit = consumeRateLimit(`html:${clientKey}`, Date.now(), 120)
    if (!limit.allowed) {
      return failure(429, 'rate_limited', { headers: { 'retry-after': String(limit.retryAfterSeconds) } })
    }
    return analysePastedHtml(parsed.html, parsed.label)
  }

  const limit = consumeRateLimit(`url:${clientKey}`)
  if (!limit.allowed) {
    return failure(429, 'rate_limited', { headers: { 'retry-after': String(limit.retryAfterSeconds) } })
  }
  return analyseUrl(parsed.url)
}

async function analyseUrl(rawUrl: string): Promise<Response> {
  let startUrl: URL
  try {
    startUrl = parsePublicUrl(rawUrl)
  } catch (error) {
    return unsafeFailure(error)
  }

  try {
    const robots = await checkRobots(startUrl)
    if (!robots.allowed) {
      return failure(403, 'robots_disallowed', { robots })
    }

    const checkedOrigins = new Set<string>([startUrl.origin])
    const page = await fetchPublic(startUrl, {
      timeoutMs: PAGE_TIMEOUT_MS,
      maxBytes: MAX_PAGE_BYTES,
      accept: PAGE_ACCEPT,
      onRedirect: async (nextUrl) => {
        if (checkedOrigins.has(nextUrl.origin)) return
        checkedOrigins.add(nextUrl.origin)
        const hopRobots = await checkRobots(nextUrl)
        if (!hopRobots.allowed) {
          throw new RobotsDisallowedError(hopRobots)
        }
      },
    })

    if (page.status >= 400) {
      return failure(502, 'upstream_error', { robots, detail: { status: page.status } })
    }

    const contentType = readContentType(page)
    if (!contentType || !EXTRACTABLE_TYPE.test(contentType)) {
      return failure(415, 'unsupported_content', { robots })
    }

    const html = decodeBody(page.body, contentType)
    const extracted = extractSiteFromHtml({
      html,
      sourceUrl: page.finalUrl.toString(),
      robots,
      fetchedAt: new Date().toISOString(),
    })
    const landing = needsRenderedFallback(html) ? await withRenderedText(extracted, page.finalUrl) : extracted
    const htmlSubpages = selectSubpageUrls(html, page.finalUrl)
    const discovered = htmlSubpages.length > 0 ? htmlSubpages : await discoverSitemapSubpages(page.finalUrl)
    const subpages = await fetchSubpages(discovered, htmlSubpages.length === 0)
    const site = mergeSiteExtracts(landing, subpages)
    return NextResponse.json({ ok: true, site } satisfies FetchSiteResponse)
  } catch (error) {
    if (error instanceof RobotsDisallowedError) {
      return failure(403, 'robots_disallowed', { robots: error.decision })
    }
    return fetchFailure(error, startUrl)
  }
}

async function withRenderedText(site: SiteExtract, target: URL): Promise<SiteExtract> {
  const markdown = await fetchRenderedText(target)
  return markdown ? mergeRenderedText(site, markdown) : site
}

/** Subpages are best effort: a refusal, failure, or non-HTML response skips that page without failing the analysis. */
async function discoverSitemapSubpages(pageUrl: URL): Promise<URL[]> {
  try {
    const sitemapUrl = new URL('/sitemap.xml', pageUrl.origin)
    const robots = await checkRobots(sitemapUrl)
    if (!robots.allowed) return []
    const response = await fetchPublic(sitemapUrl, {
      timeoutMs: SITEMAP_TIMEOUT_MS,
      maxBytes: SITEMAP_MAX_BYTES,
      accept: SITEMAP_ACCEPT,
    })
    if (response.status >= 400 || response.finalUrl.origin !== pageUrl.origin) return []
    const xml = decodeBody(response.body, readContentType(response) || 'application/xml')
    return selectSitemapUrls(xml, pageUrl, MAX_SITEMAP_SUBPAGES)
  } catch {
    return []
  }
}

async function fetchSubpages(urls: URL[], allowRenderedOnTop = false): Promise<SiteExtract[]> {
  const pages = await Promise.all(urls.map((url, index) => loadSubpage(url, allowRenderedOnTop && index === 0)))
  return pages.filter((site): site is SiteExtract => site !== null)
}

async function loadSubpage(url: URL, allowRenderedFallback = false): Promise<SiteExtract | null> {
  try {
    const robots = await checkRobots(url)
    if (!robots.allowed) return null

    const page = await fetchPublic(url, {
      timeoutMs: PAGE_TIMEOUT_MS,
      maxBytes: MAX_PAGE_BYTES,
      accept: PAGE_ACCEPT,
    })
    const contentType = readContentType(page)
    if (page.status >= 400 || page.finalUrl.origin !== url.origin) return null
    if (!contentType || !EXTRACTABLE_TYPE.test(contentType)) return null

    const html = decodeBody(page.body, contentType)
    const extracted = extractSiteFromHtml({
      html,
      sourceUrl: page.finalUrl.toString(),
      robots,
      fetchedAt: new Date().toISOString(),
    })
    return allowRenderedFallback && needsRenderedFallback(html) ? await withRenderedText(extracted, page.finalUrl) : extracted
  } catch {
    return null
  }
}

function readContentType(response: PublicResponse): string | undefined {
  const value = response.headers['content-type']
  return typeof value === 'string' ? value : undefined
}

function analysePastedHtml(html: string, label: string): Response {
  const robots: RobotsDecision = {
    checked: false,
    allowed: true,
    note: message('robots.notChecked'),
  }
  const sourceUrl = `pasted:${label || 'text'}`
  const site = extractSiteFromHtml({
    html,
    sourceUrl,
    robots,
    fetchedAt: new Date().toISOString(),
  })
  return NextResponse.json({ ok: true, site } satisfies FetchSiteResponse)
}

async function parseBody(request: Request): Promise<ParsedRequest | null> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return null
  }
  if (!body || typeof body !== 'object') return null

  const record = body as Record<string, unknown>
  if (typeof record.url === 'string' && record.url.length > 0 && record.url.length <= MAX_URL_LENGTH) {
    return { kind: 'url', url: record.url }
  }
  if (typeof record.html === 'string' && record.html.trim().length > 0) {
    if (record.html.length > MAX_PASTED_HTML_LENGTH) return null
    const label = typeof record.label === 'string' ? record.label.slice(0, 120) : ''
    return { kind: 'html', html: record.html, label }
  }
  return null
}

function unsafeFailure(error: unknown): Response {
  if (error instanceof UnsafeTargetError) {
    return failure(422, 'unsafe_target')
  }
  return failure(400, 'invalid_url')
}

function fetchFailure(error: unknown, url: URL): Response {
  if (error instanceof UnsafeTargetError) {
    return failure(422, 'unsafe_target')
  }
  if (error instanceof FetchFailedError) {
    if (error.code === 'timeout') return failure(504, 'timeout')
    if (error.code === 'too_large') return failure(413, 'too_large')
    if (error.code === 'redirect_loop') return failure(502, 'redirect_loop')
    return failure(502, 'network', { detail: { host: String(normalizeHostname(url)) } })
  }
  console.error('[fetch-site] unexpected failure', error)
  return failure(500, 'internal')
}

function failure(status: number, code: string, options: FailureOptions = {}): Response {
  const body: FetchSiteResponse = {
    ok: false,
    code,
    ...(options.robots ? { robots: options.robots } : {}),
    ...(options.detail ? { detail: options.detail } : {}),
  }
  return NextResponse.json(body, { status, headers: options.headers })
}
