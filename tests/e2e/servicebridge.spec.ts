import { expect, test } from '@playwright/test'

const BASE_ORIGIN_FILES = [
  '/agent-manifest.json',
  '/service_broker.network.json',
  '/links.json',
  '/agent-mcp.json',
  '/.well-known/nsdeploy.json',
  '/.well-known/nsdeploy-agent.json',
  '/site-actions.js',
  '/bridge/action-bridge.html',
  '/bridge/agent-manifest.json',
  '/bridge/bridge-actions.js',
  '/runtime/index.js',
  '/runtime/sandbox-worker.js',
]

test('publishes compliant Open Agentic Web files, CORS headers, and browser runtime', async ({ page, request }) => {
  for (const path of BASE_ORIGIN_FILES) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(200)
    expect(res.headers()['access-control-allow-origin'], path).toBe('*')
  }

  const manifestRes = await request.get('/agent-manifest.json')
  const manifest = await manifestRes.json()
  expect(manifest.deployment.mode).toBe('static')
  expect(manifest.llm_router.base_url).toBe('https://api.otari.ai/api/v1')
  expect(manifest.peer_policy.mode).toBe('closed')
  expect(manifest.allowed_peers).toContain('https://lingo-bridge-271272218381.us-central1.run.app')

  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/bridge/action-bridge.html')
  expect(errors).toEqual([])

  await page.goto('/')
  const runtimeLoaded = await page.evaluate(async () => {
    const runtimeUrl = window.location.origin + '/runtime/index.js'
    const mod = await import(/* webpackIgnore: true */ runtimeUrl)
    const engine = new mod.Engine({
      originUrl: window.location.origin,
      sandboxWorkerUrl: window.location.origin + '/runtime/sandbox-worker.js',
    })
    await engine.loadTop()
    return typeof mod.Engine === 'function'
  })
  expect(runtimeLoaded).toBe(true)
})

test('enforces SSRF protection and request validation on /api/fetch-site', async ({ request }) => {
  const blockedUrls = [
    'http://127.0.0.1:3000/',
    'http://169.254.169.254/latest/meta-data/',
    'http://localhost:8080/',
    'ftp://example.com/prices.html',
  ]
  for (const url of blockedUrls) {
    const res = await request.post('/api/fetch-site', { data: { url } })
    expect(res.status(), url).toBe(422)
    const body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.code).toBe('unsafe_target')
  }

  const invalidRes = await request.post('/api/fetch-site', { data: {} })
  expect(invalidRes.status()).toBe(400)
  const invalidBody = await invalidRes.json()
  expect(invalidBody.code).toBe('invalid_body')
})

test('compares pasted offers deterministically in zero-key mode with provenance', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()

  await page.getByText('Paste raw text or HTML instead').click()
  await page.getByLabel('Label').fill('Cheap Bike Shop')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Cheap Bike Shop</title></head><body><ul><li>Basic tune-up: 100 PLN per item</li><li>Wheel truing: 20 PLN per item</li></ul></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()

  await page.getByLabel('Label').fill('Premium Bike Shop')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Premium Bike Shop</title></head><body><ul><li>Basic tune-up: 200 PLN per item</li><li>Wheel truing: 50 PLN per item</li></ul></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()

  await page.getByRole('textbox', { name: 'Request' }).fill('Basic tune-up')
  await page.getByLabel('Primary quantity').fill('2')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()

  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Cheap Bike Shop')
  await expect(rows.nth(0)).toContainText('200.00 PLN')
  await expect(rows.nth(1)).toContainText('Premium Bike Shop')
  await expect(rows.nth(1)).toContainText('400')

  await page.getByText('Provenance & Grounding').first().click()
  await expect(page.getByText('Basic tune-up: 100 PLN per item').first()).toBeVisible()
})

test('keeps private notes browser-only and enforces ConsentCard before calling Lingo Bridge', async ({ page }) => {
  const secretCanary = 'SECRET_CANARY_GATE_9988'
  const leakedRequests: string[] = []
  const lingoNetworkHits: string[] = []

  page.on('request', (req) => {
    const url = req.url()
    const body = req.postData() || '' 
    if (url.includes(secretCanary) || body.includes(secretCanary)) {
      leakedRequests.push(url)
    }
    if (url.includes('lingo-bridge-271272218381.us-central1.run.app')) {
      lingoNetworkHits.push(url)
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByLabel('Private customer notes (stays in browser only)').fill(secretCanary)
  await page.getByLabel('Load example').selectOption('bicycle-price-list')
  await page.getByRole('textbox', { name: 'Request' }).fill('Basic tune-up')
  await page.getByLabel('Primary quantity').fill('2')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()
  await expect(page.getByText('Analysed', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Run Multi-Agent Network (Browser)' }).click()

  await page.getByRole('tab', { name: 'Agent Network Trace' }).click()
  await expect(page.getByText('Website Reader Agent').first()).toBeVisible()
  await expect(page.getByText('Quote Calculator').first()).toBeVisible()
  await expect(page.getByText('Service Coordinator').first()).toBeVisible()

  await page.getByRole('button', { name: 'Request localization for the brief' }).click()
  const consentCard = page.getByRole('group', { name: /Consent request/i })
  await expect(consentCard).toBeVisible()
  await expect(consentCard).toContainText('https://lingo-bridge-271272218381.us-central1.run.app')
  const previewText = await consentCard.locator('pre').innerText()
  expect(previewText.length).toBeLessThanOrEqual(140)
  expect(previewText).not.toContain(secretCanary)
  expect(previewText).toMatch(/Bike|Basic tune-up/i)

  await consentCard.getByRole('button', { name: 'Decline' }).click()
  await expect(page.getByText('Consent declined; nothing was sent.')).toBeVisible()
  expect(lingoNetworkHits).toEqual([])

  await page.getByRole('button', { name: 'Request localization for the brief' }).click()
  await page.getByRole('button', { name: 'Allow once' }).click()
  await expect(
    page.getByText(/Verified Lingo Bridge Assistant live via action bridge|Received localized brief/),
  ).toBeVisible({ timeout: 20000 })

  await page.getByRole('tab', { name: 'Live Quotes & Comparison' }).click()
  await page.getByRole('button', { name: 'Prepare Inquiry' }).click()
  const draftField = page.getByLabel('Draft message (editable)')
  await expect(draftField).toBeVisible()
  await expect(draftField).not.toHaveValue(new RegExp(secretCanary))

  await page.getByLabel('Include my private context in the draft').check()
  await expect(draftField).toHaveValue(new RegExp(secretCanary))
  expect(leakedRequests).toEqual([])
})

test('loads all 8 Open Agentic Web files and switches theme and locale', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByRole('tab', { name: 'Open Agentic Web Files' }).click()

  const expectedTitles = [
    'agent-manifest.json',
    'service_broker.network.json',
    'service_broker.hocon',
    'links.json',
    'agent-mcp.json',
    '.well-known/nsdeploy.json',
    'site-actions.js',
    'bridge/bridge-actions.js',
  ]
  for (const title of expectedTitles) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  }
  await expect(page.getByText('"service_broker_front"').first()).toBeVisible()
  await expect(page.locator('[role="tabpanel"] [role="alert"]')).toHaveCount(0)

  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)

  await page.getByRole('button', { name: 'PL', exact: true }).click()
  await expect(page.getByText('Otwarty broker usług dla sieci agentów')).toBeVisible()
})

test('extracts US dollar prefix pricing and per-room units deterministically', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByText('Paste raw text or HTML instead').click()
  await page.getByLabel('Label').fill('Mile High Carpet Care')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Mile High Carpet Care</title></head><body><p>Call (719) 555-0199</p><ul><li>Steam carpet cleaning: $50 per room</li><li>Staircase cleaning: $35 per stair</li></ul></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()
  await page.getByRole('textbox', { name: 'Request' }).fill('Steam carpet cleaning')
  await page.getByLabel('Primary quantity').fill('3')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()
  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('Mile High Carpet Care')
  await expect(rows.nth(0)).toContainText('150')
  await expect(page.getByText('(719) 555-0199')).toBeVisible()
})

test('auto-routes EU Otari keys and extracts token from pasted shell snippet', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByRole('button', { name: /AI model settings/i }).click()

  const dialog = page.getByRole('dialog')
  const endpointInput = dialog.getByLabel(/Endpoint/i)
  const keyInput = dialog.getByLabel(/API key/i)
  await expect(endpointInput).toHaveValue('https://api.otari.ai/api/v1')

  await keyInput.fill('export OTARI_API_KEY=otk_v1_eu_demo123456 curl https://eu.api.otari.ai/api/v1/chat/completions')
  await expect(keyInput).toHaveValue('otk_v1_eu_demo123456')
  await expect(endpointInput).toHaveValue('https://eu.api.otari.ai/api/v1')

  await keyInput.fill('Bearer otk_v1_us_demo987654')
  await expect(keyInput).toHaveValue('otk_v1_us_demo987654')
  await expect(endpointInput).toHaveValue('https://api.otari.ai/api/v1')

  await keyInput.fill('export OTARI_API_KEY=otk_v1_eu_demo123456curl https://eu.api.otari.ai/api/v1/chat/completions')
  await expect(keyInput).toHaveValue('otk_v1_eu_demo123456')
  await expect(endpointInput).toHaveValue('https://eu.api.otari.ai/api/v1')

  await dialog.getByRole('button', { name: /Save/i }).click()
  await expect(dialog).toBeHidden()

  const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('servicebridge.ai-settings.v1') || '{}'))
  expect(stored.apiKey).toBe('otk_v1_eu_demo123456')
  expect(stored.baseUrl).toBe('https://eu.api.otari.ai/api/v1')

  await page.getByRole('button', { name: /AI model settings/i }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Clear/i }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  const cleared = await page.evaluate(() => JSON.parse(window.localStorage.getItem('servicebridge.ai-settings.v1') || '{}'))
  expect(cleared.apiKey).toBe('')
})

test('exposes SEO endpoints, SSR tab aria-controls, and heading names for od/from prices', async ({ page, request }) => {
  for (const path of ['/robots.txt', '/sitemap.xml', '/manifest.webmanifest', '/opengraph-image', '/icon', '/apple-icon']) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(200)
  }

  const homeHtml = await (await request.get('/')).text()
  expect(homeHtml).toContain('apple-touch-icon')

  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  const activeTab = page.getByRole('tab', { selected: true })
  const controlsId = await activeTab.getAttribute('aria-controls')
  expect(controlsId).toBeTruthy()
  await expect(page.getByRole('tabpanel')).toHaveAttribute('id', String(controlsId))

  await page.getByText('Paste raw text or HTML instead').click()
  await page.getByLabel('Label').fill('Sweet Pastry Studio')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Sweet Pastry Studio</title></head><body><h3>Wedding cake</h3><p>from 600 PLN per item</p><h3>Candy bar</h3><p>Cena: od 1500 PLN</p></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()

  await page.getByRole('textbox', { name: 'Request' }).fill('Candy bar')
  await page.getByLabel('Primary quantity').fill('2')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()

  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('Sweet Pastry Studio')
  await expect(rows.nth(0)).toContainText('3,000.00 PLN')
  await expect(page.getByText('Candy bar', { exact: true }).first()).toBeVisible()
})
test('applies pointer cursor globally and binds Polish typographic orphans', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'PL', exact: true }).click()
  expect(await page.locator('#sources-heading').textContent()).toBe('Strony firm i\u00a0potrzeby')
  expect(await page.getByRole('button', { name: /Analizuj/ }).textContent()).toBe('Analizuj i\u00a0wyceń (bez klucza)')
  const buttonCursor = await page.getByRole('button', { name: 'EN', exact: true }).evaluate((el) => getComputedStyle(el).cursor)
  const tabCursor = await page.getByRole('tab', { name: /Przebieg/ }).evaluate((el) => getComputedStyle(el).cursor)
  const selectCursor = await page.getByLabel('Wczytaj przykład').evaluate((el) => getComputedStyle(el).cursor)
  const summaryCursor = await page.getByText('Wklej tekst lub HTML zamiast adresu').evaluate((el) => getComputedStyle(el).cursor)
  expect(buttonCursor).toBe('pointer')
  expect(tabCursor).toBe('pointer')
  expect(selectCursor).toBe('pointer')
  expect(summaryCursor).toBe('pointer')
  await page.getByRole('tab', { name: 'Pliki otwartej sieci agentów' }).click()
  const linkCursor = await page.getByRole('tabpanel').locator('a[href]').first().evaluate((el) => getComputedStyle(el).cursor)
  expect(linkCursor).toBe('pointer')
})
test('loads global multi-vendor USD comparison preset and supports universal updateRequest', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByLabel('Load example').selectOption('global-vendor-comparison')
  await page.getByRole('textbox', { name: 'Request' }).fill('Technical audit')
  await page.getByLabel('Primary quantity').fill('1')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()
  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Harborline Digital Services')
  await expect(rows.nth(0)).toContainText('180')
  await expect(rows.nth(1)).toContainText('Northstar Cloud Studio')
  await expect(rows.nth(1)).toContainText('240')
  await page.evaluate(() => (window as unknown as { __serviceBridgeActions?: { updateRequest: (a: Record<string, unknown>) => void } }).__serviceBridgeActions?.updateRequest({ primaryQuantity: 2 }))
  await expect(rows.nth(0)).toContainText('360')
})

test('extracts HTML table pricing in GBP, CHF, and CAD currencies deterministically', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByText('Paste raw text or HTML instead').click()
  await page.getByLabel('Label').fill('Global Advisory Table')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Global Advisory Table</title></head><body><table><tbody><tr><td>Security audit</td><td>&pound;120</td><td>per item</td></tr><tr><td>Cloud consulting</td><td>CHF 250</td><td>per hr</td></tr><tr><td>API onboarding</td><td>CA$ 300</td><td>per project</td></tr></tbody></table></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()

  await page.getByRole('textbox', { name: 'Request' }).fill('Security audit and Cloud consulting')
  await page.getByLabel('Primary quantity').fill('2')
  await page.getByLabel('Second quantity').fill('1')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()

  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('Global Advisory Table')
  await expect(rows.nth(0)).toContainText('240')
  await expect(rows.nth(0)).toContainText('£')
  await expect(rows.nth(0)).toContainText('CHF')
  await expect(rows.nth(0)).toContainText('250')

  await page.getByRole('textbox', { name: 'Request' }).fill('API onboarding')
  await page.getByLabel('Primary quantity').fill('2')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()

  await expect(rows.nth(0)).toContainText('600')
  await expect(rows.nth(0)).toContainText('CA$')
})

test('computes deterministic SHA-256 evidence hashes and exports verifiable quote audit JSON', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByLabel('Load example').selectOption('global-vendor-comparison')
  await page.getByRole('textbox', { name: 'Request' }).fill('Technical audit')
  await page.getByLabel('Primary quantity').fill('2')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()

  await page.getByText('Provenance & Grounding').first().click()
  const hashLine = page.locator('article details').first().getByText(/SHA-256:\s+[0-9a-f]{64}/)
  await expect(hashLine).toBeVisible()
  const uiHash = ((await hashLine.textContent()) ?? '').replace(/^SHA-256:\s*/, '').trim()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download audit JSON' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('servicebridge-quote-audit.json')
  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  if (stream) {
    for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  }
  const audit = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  expect(audit.schema).toBe('servicebridge.quote-audit.v1')
  expect(audit.reportSha256).toMatch(/^[0-9a-f]{64}$/)
  expect(audit.quotes).toHaveLength(2)
  expect(audit.quotes[0].lines[0].evidenceSha256).toBe(uiHash)
  expect(audit.quotes[0].lines[0].sourceUrl).toBeTruthy()
  expect(audit.quotes[0].lines[0].locator.key).toMatch(/^locator\./)
  expect(JSON.stringify(audit)).not.toContain('privateNote')
})

test('auto-analyses idle loaded sources when running multi-agent network directly', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByLabel('Load example').selectOption('global-vendor-comparison')
  await page.getByRole('textbox', { name: 'Request' }).fill('Technical audit')
  await page.getByRole('button', { name: 'Run Multi-Agent Network (Browser)' }).click()

  await expect(page.getByText('Analyze at least one website before running the network.')).toHaveCount(0)
  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Harborline Digital Services')
  await page.getByRole('tab', { name: 'Agent Network Trace' }).click()
  await expect(page.getByText('Service Coordinator').first()).toBeVisible()
})

test('handles mixed currencies without false ranking, avoids pasted: hrefs, and supports multi-email selection', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByText('Paste raw text or HTML instead').click()

  await page.getByLabel('Label').fill('Polish Vendor')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Polish Vendor</title></head><body><p>Email: one@pl.example</p><ul><li>Service pack: 200 PLN per item</li></ul></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()

  await page.getByLabel('Label').fill('Euro Vendor')
  await page.getByLabel('Text or HTML').fill(
    '<!doctype html><html><head><title>Euro Vendor</title></head><body><p>sales@eu.example, quotes@eu.example</p><ul><li>Service pack: 100 EUR per item</li></ul></body></html>',
  )
  await page.getByRole('button', { name: 'Add pasted content' }).click()

  await page.getByRole('textbox', { name: 'Request' }).fill('Service pack')
  await page.getByLabel('Primary quantity').fill('1')
  await page.getByLabel('Second quantity').fill('0')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()

  await expect(page.getByText(/Quotes use different currencies/i)).toBeVisible()
  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Polish Vendor')
  await expect(rows.nth(1)).toContainText('Euro Vendor')
  await expect(page.locator('a[href^="pasted:"]')).toHaveCount(0)

  const euroCard = page.locator('article').filter({ hasText: 'Euro Vendor' })
  await euroCard.getByRole('button', { name: 'Prepare Inquiry' }).click()
  const dialog = page.getByRole('dialog')
  const recipient = dialog.getByLabel('Recipient email')
  await expect(recipient).toBeVisible()
  await recipient.selectOption('quotes@eu.example')
  await dialog.locator('input[type="checkbox"]').last().check()
  await expect(dialog.getByRole('link', { name: 'Open in mail app', exact: true })).toHaveAttribute('href', /^mailto:quotes%40eu\.example/i)
})

test('window.__serviceBridgeActions returns fresh site extract and updated request state', async ({ page }) => {
  await page.route('**/api/fetch-site', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        site: {
          sourceUrl: 'https://mock-vendor.example/',
          businessName: 'Mock Vendor Co',
          title: 'Mock Vendor Co',
          description: '',
          fetchedAt: '2026-12-29T00:00:00Z',
          robots: { checked: true, allowed: true, note: { key: 'robots.allowed' } },
          contacts: { emails: ['hi@mock-vendor.example'], phones: [], links: [] },
          offers: [
            {
              id: 'O1',
              name: 'Mock audit',
              price: 120,
              currency: 'USD',
              unit: 'item',
              provenance: {
                sourceUrl: 'https://mock-vendor.example/pricing',
                locator: { key: 'locator.textLine', params: { line: 2 } },
                verbatim: 'Mock audit: $120 per item',
              },
            },
          ],
          excerpts: [],
          warnings: [],
        },
      }),
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()

  const analyzeRes = await page.evaluate(async () => {
    const win = window as unknown as {
      __serviceBridgeActions?: {
        analyzeUrl: (u: string) => Promise<{ ok: boolean; site?: { businessName: string } }>
      }
    }
    return win.__serviceBridgeActions?.analyzeUrl('https://mock-vendor.example/pricing')
  })
  expect(analyzeRes?.ok).toBe(true)
  expect(analyzeRes?.site?.businessName).toBe('Mock Vendor Co')

  const updateRes = await page.evaluate(() => {
    const win = window as unknown as {
      __serviceBridgeActions?: {
        updateRequest: (a: { request?: string; primaryQuantity?: number }) => {
          ok: boolean
          request: string
          params: { primary: { quantity: number } }
        }
      }
    }
    return win.__serviceBridgeActions?.updateRequest({ request: 'Mock audit', primaryQuantity: 3 })
  })
  expect(updateRes?.ok).toBe(true)
  expect(updateRes?.request).toBe('Mock audit')
  expect(updateRes?.params.primary.quantity).toBe(3)

  const rows = page.locator('table tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('Mock Vendor Co')
  await expect(rows.nth(0)).toContainText('360')

  await page.getByText('Provenance & Grounding').first().click()
  await expect(page.locator('article details a[href="https://mock-vendor.example/pricing"]')).toBeVisible()
})

test('AgentChatPanel reflects loaded sites in zero-key mode without external LLM calls', async ({ page }) => {
  const externalLlmHits: string[] = []
  page.on('request', (req) => {
    if (/otari\.ai|openrouter\.ai|openai\.com/i.test(req.url())) {
      externalLlmHits.push(req.url())
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByLabel('Load example').selectOption('global-vendor-comparison')
  await page.getByRole('button', { name: 'Analyze & Quote (Zero-Key)' }).click()
  await expect(page.locator('table tbody tr')).toHaveCount(2)

  await page.locator('[data-agent-check="input"]').fill('What is loaded?')
  await page.locator('[data-agent-check="send"]').click()
  await expect(page.getByText(/Loaded sites:\s*2/)).toBeVisible()
  expect(externalLlmHits).toEqual([])
})
