import type { TranslationKey } from '@/src/i18n/en'

export type ComparisonSitePreset = { labelKey: TranslationKey; html: string }

export type SampleSource =
  | { kind: 'url'; url: string }
  | { kind: 'html'; html: string }
  | { kind: 'comparison'; sites: readonly ComparisonSitePreset[] }

export type SamplePreset = {
  id: string
  labelKey: TranslationKey
  source: SampleSource
}

const NORTHSTAR_HTML = `<!doctype html><html lang="en"><head><title>Northstar Cloud Studio</title></head><body><h1>Northstar Cloud Studio</h1><p>Email: quotes@northstar-studio.example | Phone: +1 (206) 555-0142</p><ul><li>Technical audit: $240 per item</li><li>Architecture review: $150 per hour</li><li>Migration setup: $320 per item</li></ul></body></html>`

const HARBORLINE_HTML = `<!doctype html><html lang="en"><head><title>Harborline Digital Services</title></head><body><h1>Harborline Digital Services</h1><p>Email: hello@harborline-digital.example | Phone: +44 20 7946 0184</p><ul><li>Technical audit: $180 per item</li><li>Architecture review: $135 per hour</li><li>Migration setup: $290 per item</li></ul></body></html>`

const BICYCLE_PRICE_LIST_HTML = `<!doctype html><html lang="en"><head><title>Bike & Mobility Workshop</title></head><body><h1>Bike & Mobility Workshop Price List</h1><ul><li>Basic tune-up: 150 EUR per item</li><li>Wheel truing: 40 EUR per item</li><li>Workshop labour: 120 EUR per hour</li><li>Drivetrain cleaning: 60 EUR per item</li></ul></body></html>`

export const SAMPLE_PRESETS: readonly SamplePreset[] = [
  {
    id: 'global-vendor-comparison',
    labelKey: 'sample.globalComparison',
    source: {
      kind: 'comparison',
      sites: [
        { labelKey: 'sample.northstar', html: NORTHSTAR_HTML },
        { labelKey: 'sample.harborline', html: HARBORLINE_HTML },
      ],
    },
  },
  {
    id: 'bicycle-price-list',
    labelKey: 'sample.bicycle',
    source: { kind: 'html', html: BICYCLE_PRICE_LIST_HTML },
  },
]
