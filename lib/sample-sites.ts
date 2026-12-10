import type { TranslationKey } from '@/src/i18n/en'

export type SampleSource = { kind: 'url'; url: string } | { kind: 'html'; html: string }

export type SamplePreset = {
  id: string
  labelKey: TranslationKey
  source: SampleSource
}

const BICYCLE_PRICE_LIST_HTML = `<!doctype html>
<html lang="en">
<head><title>Bike Workshop</title></head>
<body>
<h1>Bike Workshop Price List</h1>
<ul>
<li>Basic tune-up: 150 PLN per item</li>
<li>Wheel truing: 40 PLN per item</li>
<li>Workshop labour: 120 PLN per hour</li>
<li>Drivetrain cleaning: 60 PLN per item</li>
</ul>
</body>
</html>`

export const SAMPLE_PRESETS: readonly SamplePreset[] = [
  {
    id: 'local-service-site',
    labelKey: 'sample.localService',
    source: { kind: 'url', url: 'https://pranie-dywanow.j.pl/' },
  },
  {
    id: 'bicycle-price-list',
    labelKey: 'sample.bicycle',
    source: { kind: 'html', html: BICYCLE_PRICE_LIST_HTML },
  },
]
