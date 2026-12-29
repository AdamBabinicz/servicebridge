import { isByokConfigured, normalizeAiSettings, type AiSettings } from '@/lib/ai-settings'

export type PartnerDescriptor = {
  networkUrl: string
  origin: string
  label: string
}

type ManifestShape = {
  allowed_peers?: string[]
}

type NetworkShape = {
  link_labels?: Record<string, string>
}

export async function loadDeclaredPartner(): Promise<PartnerDescriptor | null> {
  const [mRes, nRes] = await Promise.all([
    fetch('/agent-manifest.json', { cache: 'no-store' }),
    fetch('/service_broker.network.json', { cache: 'no-store' }),
  ])
  if (!mRes.ok || !nRes.ok) {
    throw new Error('Could not load agent-manifest.json or service_broker.network.json')
  }
  const manifest = (await mRes.json()) as ManifestShape
  const network = (await nRes.json()) as NetworkShape
  const allowed = new Set((manifest.allowed_peers ?? []).map((item) => new URL(item).origin))
  const entries = Object.entries(network.link_labels ?? {})
  for (const [networkUrl, label] of entries) {
    const origin = new URL(networkUrl).origin
    if (allowed.has(origin)) {
      return { networkUrl, origin, label }
    }
  }
  return null
}

type RuntimeEngine = {
  onConsent: ((info: unknown) => Promise<string>) | null
  loadTop: () => Promise<unknown>
  resolveRemote: (ref: string, chain: string[], parentSpan: unknown) => Promise<{
    brand?: string
    invoke: (req: { user_message: { text: string }; sly_data: Record<string, unknown> }) => Promise<unknown>
  }>
}

type RuntimeModule = {
  Engine: new (opts: {
    originUrl: string
    sandboxWorkerUrl: string
    byokKey?: string
    routerOverride?: string
    modelOverride?: string
  }) => RuntimeEngine
}

export type PartnerLocalizationOutcome =
  | { ok: true; text: string; brand: string }
  | { ok: false; kind: 'needsKey' | 'error'; reason: string; brand?: string }

export const PARTNER_REQUEST_PREVIEW_LIMIT = 140

export function buildLocalizationPrompt(summary: string, targetLanguage: 'en' | 'pl'): string {
  const targetName = targetLanguage === 'pl' ? 'Polish' : 'English'
  return `Localize to ${targetName} (exact prices/units, no contacts):\n${summary.trim()}`
}

export async function localizeWithRuntimePartner({
  partnerUrl,
  summary,
  targetLanguage,
  settings,
  onConsent,
}: {
  partnerUrl: string
  summary: string
  targetLanguage: 'en' | 'pl'
  settings: AiSettings
  onConsent?: (info: unknown) => Promise<'allow' | 'decline'>
}): Promise<PartnerLocalizationOutcome> {
  const originUrl = window.location.origin
  const runtimeUrl = originUrl + '/runtime/index.js'
  const mod = (await import(/* webpackIgnore: true */ runtimeUrl)) as RuntimeModule
  const normalized = normalizeAiSettings(settings)
  const byok = isByokConfigured(normalized)
  const engine = new mod.Engine({
    originUrl,
    sandboxWorkerUrl: originUrl + '/runtime/sandbox-worker.js',
    byokKey: byok ? normalized.apiKey : '',
    routerOverride: byok ? normalized.baseUrl : '',
    modelOverride: byok ? normalized.model : '',
  })
  engine.onConsent = onConsent ?? (async () => 'decline')
  await engine.loadTop()
  const session = await engine.resolveRemote(partnerUrl, [], null)
  const brand = session.brand || 'Lingo Bridge Assistant'

  if (!byok) {
    return { ok: false, kind: 'needsKey', reason: 'API key required for live partner inference.', brand }
  }

  const prompt = buildLocalizationPrompt(summary, targetLanguage)
  const result = await session.invoke({ user_message: { text: prompt }, sly_data: {} })

  if (typeof result === 'string') {
    return { ok: false, kind: 'error', reason: result, brand }
  }
  const text = result && typeof result === 'object' && 'text' in result && typeof result.text === 'string'
    ? result.text.trim()
    : ''
  if (!text || text.startsWith('Skipped ') || text.startsWith('Error from')) {
    return { ok: false, kind: 'error', reason: text || 'Partner returned an empty response.', brand }
  }
  return { ok: true, text, brand }
}
