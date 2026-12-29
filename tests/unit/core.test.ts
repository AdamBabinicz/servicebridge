import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { UnsafeTargetError, isPrivateIp, parsePublicUrl } from '@/lib/ssrf'
import { extractSiteFromHtml, inferUnit, mergeRenderedText, mergeSiteExtracts, normalizeCurrency, parseAmount } from '@/lib/html-extract'
import { computeSiteQuote, formatMoney, hasMixedCurrencies, relevance, singleComparableCurrency } from '@/lib/quote'
import { normalizeApiKey, normalizeOtariEndpoint } from '@/lib/ai-settings'
import { buildQuoteAuditReport, lineEvidenceHash, sha256Hex } from '@/lib/provenance'
import { PARTNER_REQUEST_PREVIEW_LIMIT, buildLocalizationPrompt } from '@/lib/runtime-peer'
import { isPathAllowed } from '@/lib/robots'
import { selectSitemapUrls, selectSubpageUrls } from '@/lib/subpage-links'
import { createTranslator, preventPolishOrphans } from '@/src/i18n/translate'
import { en } from '@/src/i18n/en'
import { pl } from '@/src/i18n/pl'

test('ssrf blocks loopback, private IPv4/IPv6, non-standard ports, and credentials while allowing public https', () => {
  assert.equal(isPrivateIp('127.0.0.1'), true)
  assert.equal(isPrivateIp('::ffff:192.168.1.5'), true)
  assert.equal(isPrivateIp('::ffff:7f00:1'), true)
  assert.equal(isPrivateIp('169.254.169.254'), true)
  assert.equal(isPrivateIp('8.8.8.8'), false)
  assert.throws(() => parsePublicUrl('http://localhost:3000'), UnsafeTargetError)
  assert.throws(() => parsePublicUrl('https://user:pass@example.com'), UnsafeTargetError)
  assert.throws(() => parsePublicUrl('https://example.com:8443/rates'), UnsafeTargetError)
  assert.equal(parsePublicUrl('https://northstar-studio.example/rates').hostname, 'northstar-studio.example')
})

test('html-extract parses multi-currency HTML tables, units, and European/US thousands separators', () => {
  assert.equal(parseAmount('1,300.50'), 1300.5)
  assert.equal(parseAmount('1.300,50'), 1300.5)
  assert.equal(normalizeCurrency('£'), 'GBP')
  assert.equal(normalizeCurrency('CA$'), 'CAD')
  assert.equal(normalizeCurrency('CHF'), 'CHF')
  const site = extractSiteFromHtml({
    html: '<html><head><title>Audit Co</title></head><body><table><tr><td>Security audit</td><td>&pound;120</td><td>per item</td></tr><tr><td>Cloud consulting</td><td>CHF 250</td><td>per hr</td></tr></table></body></html>',
    sourceUrl: 'https://audit.example/pricing',
    robots: { checked: false, allowed: true, note: { key: 'robots.notChecked' } },
    fetchedAt: '2026-12-11T00:00:00Z',
  })
  assert.equal(site.offers.length, 2)
  assert.equal(site.offers[0].currency, 'GBP')
  assert.equal(site.offers[0].unit, 'item')
  assert.equal(site.offers[1].currency, 'CHF')
  assert.equal(site.offers[1].unit, 'hour')
})

test('quote and provenance compute deterministic arithmetic, sha256 hashes, and verifiable audit JSON', () => {
  const site = extractSiteFromHtml({
    html: '<html><body><p>Technical audit: $180 per item</p></body></html>',
    sourceUrl: 'https://harborline.example/rates',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-11T00:00:00Z',
  })
  const quote = computeSiteQuote({
    siteKey: 's1',
    offers: site.offers,
    params: { primary: { quantity: 2 }, secondary: { quantity: 0 } },
    matches: {},
    requestText: 'Technical audit',
  })
  assert.equal(quote.totals.USD, 360)
  assert.equal(relevance('Technical audit', 'Technical audit'), 2)
  assert.equal(formatMoney(360, 'USD', 'en'), '$360.00')

  const sample = 'Security audit | £120 | żółć'
  assert.equal(sha256Hex(sample), createHash('sha256').update(sample, 'utf8').digest('hex'))
  const h = lineEvidenceHash(quote.lines[0], site.sourceUrl)
  assert.match(h, /^[0-9a-f]{64}$/)

  const report = buildQuoteAuditReport({
    sites: [{ siteKey: 's1', extract: site }],
    quoteBySite: new Map([['s1', quote]]),
    params: { primary: { quantity: 2 }, secondary: { quantity: 0 } },
    requestText: 'Technical audit',
  })
  assert.equal(report.schema, 'servicebridge.quote-audit.v1')
  assert.equal(report.quotes[0].lines[0].evidenceSha256, h)
  assert.match(report.reportSha256, /^[0-9a-f]{64}$/)
})

test('ai-settings extracts pasted shell keys and auto-routes EU Otari keys', () => {
  assert.equal(normalizeApiKey('export OTARI_API_KEY=otk_v1_eu_abc123 curl https://eu.api.otari.ai/api/v1'), 'otk_v1_eu_abc123')
  assert.equal(normalizeApiKey('Bearer otk_v1_us_xyz789'), 'otk_v1_us_xyz789')
  assert.equal(normalizeOtariEndpoint('https://api.otari.ai/api/v1', 'otk_v1_eu_abc123'), 'https://eu.api.otari.ai/api/v1')
  assert.equal(normalizeOtariEndpoint('https://eu.api.otari.ai/api/v1', 'otk_v1_us_xyz789'), 'https://api.otari.ai/api/v1')
})

test('i18n keeps en/pl keys 1:1 and binds Polish typographic orphans without mutating plainText', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(pl).sort())
  assert.equal(preventPolishOrphans('Strony firm i potrzeby w jednym miejscu'), 'Strony firm i\u00a0potrzeby w\u00a0jednym miejscu')
  assert.equal(preventPolishOrphans('a w razie czego'), 'a\u00a0w\u00a0razie czego')
  const plain = createTranslator('pl', { plainText: true })
  assert.equal(plain.t('request.analyze').includes('\u00a0'), false)
  const ui = createTranslator('pl')
  assert.equal(ui.t('request.analyze'), 'Analizuj i\u00a0wyceń (bez klucza)')
})

test('consent prompt keeps actual brief content inside the 140-char preview for EN and PL', () => {
  const brief = 'Comparison for: Technical audit\n\nHarborline Digital Services: Total $360.00\n- Technical audit: 2 items'
  for (const lang of ['en', 'pl'] as const) {
    const prompt = buildLocalizationPrompt(brief, lang)
    const preview = prompt.slice(0, PARTNER_REQUEST_PREVIEW_LIMIT)
    assert.ok(preview.length <= PARTNER_REQUEST_PREVIEW_LIMIT)
    assert.ok(preview.includes('Technical audit'), `preview missing brief subject (${lang}): ${preview}`)
    assert.ok(preview.includes('Harborline'), `preview missing vendor (${lang}): ${preview}`)
  }
})

test('provenance hash and audit report preserve subpage sourceUrl and locator', () => {
  const landingUrl = 'https://vendor.example/'
  const subpageUrl = 'https://vendor.example/pricing'
  const subpage = extractSiteFromHtml({
    html: '<html><body><p>Architecture review: $150 per hour</p></body></html>',
    sourceUrl: subpageUrl,
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  const merged = { ...subpage, sourceUrl: landingUrl }
  const quote = computeSiteQuote({
    siteKey: 's1',
    offers: merged.offers,
    params: { primary: { quantity: 2 }, secondary: { quantity: 0 } },
    matches: {},
    requestText: 'Architecture review',
  })
  const hashWithLandingFallback = lineEvidenceHash(quote.lines[0], landingUrl)
  const hashWithSubpage = lineEvidenceHash(quote.lines[0], subpageUrl)
  assert.equal(hashWithLandingFallback, hashWithSubpage)

  const report = buildQuoteAuditReport({
    sites: [{ siteKey: 's1', extract: merged }],
    quoteBySite: new Map([['s1', quote]]),
    params: { primary: { quantity: 2 }, secondary: { quantity: 0 } },
    requestText: 'Architecture review',
  })
  assert.equal(report.quotes[0].sourceUrl, landingUrl)
  assert.equal(report.quotes[0].lines[0].sourceUrl, subpageUrl)
  assert.equal(report.quotes[0].lines[0].evidenceSha256, hashWithSubpage)
  assert.ok(report.quotes[0].lines[0].locator.key.startsWith('locator.'))
})

test('inferUnit avoids false m2 positives while recognizing global square-meter formats', () => {
  assert.equal(inferUnit('Konfiguracja parametru: 100 PLN'), 'unspecified')
  assert.equal(inferUnit('Metr bieżący listwy: 40 PLN'), 'unspecified')
  assert.equal(inferUnit('Metric audit: $200 per item'), 'item')
  assert.equal(inferUnit('Cleaning room2: $50'), 'unspecified')

  assert.equal(inferUnit('Pranie dywanu: 25 zł / m²'), 'm2')
  assert.equal(inferUnit('Carpet: 30 EUR / m2'), 'm2')
  assert.equal(inferUnit('Flooring: 15 PLN / m.kw.'), 'm2')
  assert.equal(inferUnit('Tile: $12 per sq m'), 'm2')
  assert.equal(inferUnit('Cleaning: 40 zł za metr kwadratowy'), 'm2')
})

test('relevance handles 3-char keywords safely, excludes stopwords, and blocks false prefix matches', () => {
  assert.equal(relevance('car wash', 'Car detailing'), 1)
  assert.equal(relevance('car wash', 'Carpet cleaning'), 0)
  assert.equal(relevance('spa day', 'Full spa package'), 1)
  assert.equal(relevance('the and for dla oraz', 'Audit for the team'), 0)
})

test('singleComparableCurrency and hasMixedCurrencies prevent cross-currency numeric ranking', () => {
  const mk = (siteKey: string, totals: Record<string, number>) => ({ siteKey, lines: [], missing: [], totals })
  assert.equal(singleComparableCurrency([mk('a', { USD: 100 }), mk('b', { USD: 200 })]), 'USD')
  assert.equal(hasMixedCurrencies([mk('a', { USD: 100 }), mk('b', { USD: 200 })]), false)
  assert.equal(singleComparableCurrency([mk('a', { EUR: 100 }), mk('b', { PLN: 200 })]), null)
  assert.equal(hasMixedCurrencies([mk('a', { EUR: 100 }), mk('b', { PLN: 200 })]), true)
  assert.equal(singleComparableCurrency([mk('a', { GBP: 100, CHF: 200 })]), null)
  assert.equal(hasMixedCurrencies([mk('a', { GBP: 100, CHF: 200 })]), true)
  assert.equal(singleComparableCurrency([]), null)
  assert.equal(hasMixedCurrencies([]), false)
})

test('robots isPathAllowed applies longest match, wildcard end-anchor, and specific bot override', () => {
  const rules = [
    'User-agent: *',
    'Disallow: /admin',
    'Allow: /admin/public',
    'Disallow: /*.pdf$',
    '',
    'User-agent: ServiceBridgeBot',
    'Allow: /pricing',
    'Disallow: /private',
  ].join('\n')
  assert.equal(isPathAllowed(rules, '/pricing'), true)
  assert.equal(isPathAllowed(rules, '/private/rates'), false)
  assert.equal(isPathAllowed(rules, '/admin/secret'), true)

  const genericOnly = ['User-agent: *', 'Disallow: /admin', 'Allow: /admin/public', 'Disallow: /*.pdf$'].join('\n')
  assert.equal(isPathAllowed(genericOnly, '/admin/secret'), false)
  assert.equal(isPathAllowed(genericOnly, '/admin/public/list'), true)
  assert.equal(isPathAllowed(genericOnly, '/files/rates.pdf'), false)
  assert.equal(isPathAllowed(genericOnly, '/files/rates.pdf/view'), true)
})

test('extract handles event/impreza units, trims trailing title punctuation, and excludes head font links', () => {
  assert.equal(inferUnit('Namioty Imprezowe | 600 zł / impreza'), 'item')
  assert.equal(inferUnit('DJ set: $450 / event'), 'item')
  assert.equal(inferUnit('Full package: €300 per package'), 'item')

  const site = extractSiteFromHtml({
    html: '<html><head><title>Studio Demo:</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter" /><link href="https://fonts.gstatic.com" rel="preconnect" /></head><body><footer><a href="https://studio.example/contact">Contact</a></footer><p>Event rental: 600 PLN / event</p></body></html>',
    sourceUrl: 'https://studio.example/',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  assert.equal(site.businessName, 'Studio Demo')
  assert.equal(site.offers[0].unit, 'item')
  assert.deepEqual(site.contacts.links, ['https://studio.example/contact'])
})

test('businessName preserves verbatim JSON-LD name while trimming <title> fallback punctuation', () => {
  const site = extractSiteFromHtml({
    html: '<html><head><title>Fallback Name:</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"Exact Brand:"}</script></head><body><p>Service: $100 per item</p></body></html>',
    sourceUrl: 'https://brand.example/',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  assert.equal(site.businessName, 'Exact Brand:')
})

test('selectSubpageUrls discovers international pricing and service pages', () => {
  const html = '<nav><a href="/plans">Plans</a><a href="/preise">Preise</a><a href="/tarifs">Tarifs</a><a href="/packages">Packages</a><a href="/blog">Blog</a></nav>'
  const found = selectSubpageUrls(html, new URL('https://global.example/'), 4).map((u) => u.pathname)
  assert.ok(found.includes('/plans'))
  assert.ok(found.includes('/packages'))
  assert.ok(found.includes('/tarifs'))
  assert.ok(found.includes('/preise'))
  assert.ok(!found.includes('/blog'))
})

test('dedupePhones merges local and international variants across single and merged pages', () => {
  const landing = extractSiteFromHtml({
    html: '<html><body><a href="tel:+48531890827">Call</a><p>531 890 827</p><a href="tel:020 7946 0958">UK</a><p>+44 20 7946 0958</p><p>+49531890827</p></body></html>',
    sourceUrl: 'https://phones.example/',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  assert.deepEqual(landing.contacts.phones, ['+48531890827', '+44 20 7946 0958', '+49531890827'])

  const subpage = extractSiteFromHtml({
    html: '<html><body><a href="tel:+48 531 890 827">Call</a><a href="tel:0048531890827">Intl</a></body></html>',
    sourceUrl: 'https://phones.example/contact',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  assert.deepEqual(subpage.contacts.phones, ['+48 531 890 827'])
  const merged = mergeSiteExtracts(landing, [subpage])
  assert.deepEqual(merged.contacts.phones, ['+48 531 890 827', '+44 20 7946 0958', '+49531890827'])
})

test('collectStructuredOffers reads priceSpecification price, minPrice, and priceCurrency and suppresses duplicate text cards', () => {
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: 'Carpet washing' },
        priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: 28, maxPrice: 40, priceCurrency: 'PLN', unitCode: 'MTK' },
      },
      {
        '@type': 'Offer',
        name: 'Upholstery drying',
        priceSpecification: { '@type': 'UnitPriceSpecification', price: 50, priceCurrency: 'PLN', unitCode: 'C62' },
      },
      {
        '@type': 'Offer',
        name: 'Chair cleaning',
        priceSpecification: { '@type': 'UnitPriceSpecification', maxPrice: 30, priceCurrency: 'PLN', unitText: 'szt.' },
      },
    ],
  })
  const site = extractSiteFromHtml({
    html: `<html><head><script type="application/ld+json">${ld}</script></head><body><p>Color refresh: od 28 zł/m²</p><p>Express audit: 250 zł / godz.</p></body></html>`,
    sourceUrl: 'https://catalog.example/',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  assert.deepEqual(
    site.offers.map((o) => [o.name, o.price, o.currency, o.unit]),
    [
      ['Carpet washing', 28, 'PLN', 'm2'],
      ['Upholstery drying', 50, 'PLN', 'item'],
      ['Chair cleaning', 30, 'PLN', 'item'],
      ['Express audit', 250, 'PLN', 'hour'],
    ],
  )
})

test('UNIT_CODES maps E48 to item and mergeRenderedText suppresses duplicate JSON-LD price cards', () => {
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Offer',
        name: 'Inflatable castles and slides',
        priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: 800, priceCurrency: 'PLN', unitCode: 'E48' },
      },
    ],
  })
  const staticSite = extractSiteFromHtml({
    html: `<html><head><script type="application/ld+json">${ld}</script></head><body><p>Hi</p></body></html>`,
    sourceUrl: 'https://events.example/',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  assert.deepEqual(
    staticSite.offers.map((o) => [o.name, o.price, o.currency, o.unit]),
    [['Inflatable castles and slides', 800, 'PLN', 'item']],
  )

  const merged = mergeRenderedText(
    staticSite,
    '## Inflatables\nCena: 800 zł / impreza\n## Kids animations\nCena: 350 zł / godzina',
  )
  assert.deepEqual(
    merged.offers.map((o) => [o.name, o.price, o.currency, o.unit, o.provenance.locator.key]),
    [
      ['Inflatable castles and slides', 800, 'PLN', 'item', 'locator.jsonLd'],
      ['Kids animations', 350, 'PLN', 'hour', 'locator.renderedLine'],
    ],
  )
})

test('selectSitemapUrls prefers same-locale pricing and service pages from sitemap.xml', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://spa.example/</loc></url>
      <url><loc>https://spa.example/en/pricing</loc></url>
      <url><loc>https://spa.example/cennik</loc></url>
      <url><loc>https://spa.example/oferta</loc></url>
      <url><loc>https://spa.example/galeria</loc></url>
    </urlset>`
  assert.deepEqual(
    selectSitemapUrls(xml, new URL('https://spa.example/'), 2).map((u) => u.pathname),
    ['/cennik', '/oferta'],
  )
  assert.deepEqual(
    selectSitemapUrls(xml, new URL('https://spa.example/en'), 1).map((u) => u.pathname),
    ['/en/pricing'],
  )
})

test('mergeRenderedText cleans markdown bullets, brackets, price ranges, drops deposits and unitless JSON-LD duplicates', () => {
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Offer',
        name: 'Party tent',
        priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: 600, priceCurrency: 'PLN', unitCode: 'E48' },
      },
      {
        '@type': 'Offer',
        name: 'Cotton candy',
        priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: 120, priceCurrency: 'PLN', unitCode: 'HUR' },
      },
    ],
  })
  const staticSite = extractSiteFromHtml({
    html: `<html><head><script type="application/ld+json">${ld}</script></head><body><p>SPA</p></body></html>`,
    sourceUrl: 'https://spa.example/cennik',
    robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
    fetchedAt: '2026-12-29T00:00:00Z',
  })
  const markdown = [
    '## Cennik Indywidualny',
    'od 600 z\u0142',
    'Cena za sztuk\u0119',
    'od 120 z\u0142',
    '## Extra',
    '\u2022 Extra chocolate 2,5 kg (150 z\u0142)',
    '\u2022 Tablecloth (50 z\u0142)',
    '\u2022 Cena za przek\u0105ski 3,5 - 5 PLN/100 g',
    '\u2022 Extra service: 120 z\u0142 / szt.',
    '\u2022 Rezerwacja wymaga wp\u0142aty 200 z\u0142 zadatku',
  ].join('\n')
  const merged = mergeRenderedText(staticSite, markdown)
  assert.deepEqual(
    merged.offers.map((o) => [o.name, o.price, o.currency]),
    [
      ['Party tent', 600, 'PLN'],
      ['Cotton candy', 120, 'PLN'],
      ['Extra chocolate 2,5 kg', 150, 'PLN'],
      ['Tablecloth', 50, 'PLN'],
      ['Cena za przek\u0105ski', 5, 'PLN'],
      ['Extra service', 120, 'PLN'],
    ],
  )
})
