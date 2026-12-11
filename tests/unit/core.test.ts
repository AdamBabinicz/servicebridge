import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { UnsafeTargetError, isPrivateIp, parsePublicUrl } from '@/lib/ssrf'
import { extractSiteFromHtml, normalizeCurrency, parseAmount } from '@/lib/html-extract'
import { computeSiteQuote, formatMoney, relevance } from '@/lib/quote'
import { normalizeApiKey, normalizeOtariEndpoint } from '@/lib/ai-settings'
import { buildQuoteAuditReport, lineEvidenceHash, sha256Hex } from '@/lib/provenance'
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
