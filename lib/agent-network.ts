import type { AiSettings } from '@/lib/ai-settings'
import { callForcedTool, type ChatMessage, type ToolSpec } from '@/lib/llm-client'
import {
  activeLines,
  computeSiteQuote,
  formatMoney,
  formatQuantity,
  isLineId,
  LINE_IDS,
  offerKeyOf,
  offerUnitKey,
  requestLineLabel,
  type LineId,
  type LineMatch,
  type MatchState,
  type QuoteParams,
  type SiteQuote,
} from '@/lib/quote'
import type { SiteExtract, SiteOffer } from '@/lib/types'
import type { Language } from '@/src/i18n/config'
import { AppError, message, type Message } from '@/src/i18n/message'
import { createTranslator, translateMessage } from '@/src/i18n/translate'

export type AgentName = 'site_extractor' | 'quote_calculator' | 'service_broker' | 'lingo_bridge'
export type TraceStatus = 'running' | 'done' | 'skipped' | 'error'
export type TraceEmitter = (event: { agent: AgentName; status: TraceStatus; message: Message }) => void

export type SiteInput = { siteKey: string; extract: SiteExtract }

/** Brief text is written in the output language, so it is stored as plain strings. */
export type Brief = {
  summary: string
  citedOfferKeys: string[]
  caveats: string[]
  source: 'byok' | 'template'
}

export type QuoteInputs = {
  sites: SiteInput[]
  request: string
  params: QuoteParams
  matches: MatchState
}

export type NetworkRunInput = QuoteInputs & {
  mode: 'byok' | 'deterministic'
  settings: AiSettings
  language: Language
  emit: TraceEmitter
  signal?: AbortSignal
}

export type NetworkRunResult = {
  matches: MatchState
  brief: Brief
}

type Candidate = {
  offerKey: string
  siteKey: string
  offerId: string
  businessName: string
  offer: SiteOffer
}

/** Pure quote computation shared by the live UI and the agent run. Arithmetic is always deterministic. */
export function computeQuotes(inputs: QuoteInputs): SiteQuote[] {
  return inputs.sites.map(({ siteKey, extract }) =>
    computeSiteQuote({
      siteKey,
      offers: extract.offers,
      params: inputs.params,
      matches: inputs.matches,
      requestText: inputs.request,
    }),
  )
}

/**
 * Runs the three-agent pipeline. In BYOK mode, site_extractor and service_broker are LLM calls
 * forced to a tool schema; every LLM output is validated against the page data. Without a key,
 * the same steps run deterministically.
 */
export async function runServiceNetwork(input: NetworkRunInput): Promise<NetworkRunResult> {
  const lineIds = activeLines(input.params)
  if (lineIds.length === 0) {
    throw new AppError(message('errors.needQuantity'))
  }

  const candidates = buildCandidates(input.sites)
  input.emit({
    agent: 'site_extractor',
    status: 'running',
    message: message('trace.readingSites', { sites: input.sites.length, candidates: candidates.length }),
  })

  let matches = input.matches
  if (input.mode === 'byok') {
    try {
      const selected = await selectOffersWithLlm(input, candidates, lineIds)
      matches = mergeMatches(input.matches, selected)
      input.emit({
        agent: 'site_extractor',
        status: 'done',
        message: message('trace.llmSelected', { count: countSelections(selected) }),
      })
    } catch (error) {
      input.emit({
        agent: 'site_extractor',
        status: 'error',
        message: message('trace.llmSelectFailed', { reason: describe(error) }),
      })
    }
  } else {
    input.emit({ agent: 'site_extractor', status: 'done', message: message('trace.noKeyMatch') })
  }

  const quotes = computeQuotes({ ...input, matches })
  const lineCount = quotes.reduce((total, quote) => total + quote.lines.length, 0)
  input.emit({ agent: 'quote_calculator', status: 'done', message: message('trace.priced', { count: lineCount }) })

  input.emit({ agent: 'service_broker', status: 'running', message: message('trace.composing') })
  if (input.mode === 'byok') {
    try {
      const brief = await composeBriefWithLlm(input, quotes)
      input.emit({ agent: 'service_broker', status: 'done', message: message('trace.briefLlm') })
      return { matches, brief }
    } catch (error) {
      input.emit({
        agent: 'service_broker',
        status: 'error',
        message: message('trace.briefLlmFailed', { reason: describe(error) }),
      })
    }
  }

  const brief = templateBrief(input, quotes)
  input.emit({ agent: 'service_broker', status: 'done', message: message('trace.briefTemplate') })
  return { matches, brief }
}

function buildCandidates(sites: SiteInput[]): Candidate[] {
  return sites.flatMap(({ siteKey, extract }) =>
    extract.offers.map((offer) => ({
      offerKey: offerKeyOf(siteKey, offer.id),
      siteKey,
      offerId: offer.id,
      businessName: extract.businessName,
      offer,
    })),
  )
}

const SELECT_OFFERS_TOOL: ToolSpec = {
  type: 'function',
  function: {
    name: 'select_offers',
    description: 'Choose the single best candidate offer for each requested request line.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        selections: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              offer_key: { type: 'string' },
              line: { type: 'string', enum: [...LINE_IDS] },
            },
            required: ['offer_key', 'line'],
          },
        },
      },
      required: ['selections'],
    },
  },
}

async function selectOffersWithLlm(
  input: NetworkRunInput,
  candidates: Candidate[],
  lineIds: LineId[],
): Promise<MatchState> {
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'You are site_extractor, one agent in a service-broker network. For each request line, choose the single candidate offer whose wording best matches that line and the customer request. Each offer carries its own unit; do not reject an offer because its unit differs from the request. Use only offer_key values from the candidate list. Never invent offers, prices or units. Reply only through the select_offers tool.',
    },
    {
      role: 'user',
      content: JSON.stringify({
        request: input.request,
        lines: lineIds.map((lineId) => ({
          line: lineId,
          quantity: input.params[lineId].quantity,
        })),
        candidates: candidates.map((candidate) => ({
          offer_key: candidate.offerKey,
          business: candidate.businessName,
          name: candidate.offer.name,
          price: candidate.offer.price,
          currency: candidate.offer.currency,
          unit: candidate.offer.unit,
        })),
      }),
    },
  ]

  const args = await callForcedTool({
    settings: input.settings,
    messages,
    tool: SELECT_OFFERS_TOOL,
    signal: input.signal,
  })

  const candidatesByKey = new Map(candidates.map((candidate) => [candidate.offerKey, candidate]))
  const selected: MatchState = {}
  const items = isRecord(args) && Array.isArray(args.selections) ? args.selections : []

  for (const item of items) {
    if (!isRecord(item)) continue
    const candidate = typeof item.offer_key === 'string' ? candidatesByKey.get(item.offer_key) : undefined
    const lineId = item.line
    if (!candidate || !isLineId(lineId) || !lineIds.includes(lineId)) continue

    const forSite: Partial<Record<LineId, LineMatch>> = selected[candidate.siteKey] ?? {}
    forSite[lineId] = { offerId: candidate.offerId }
    selected[candidate.siteKey] = forSite
  }

  return selected
}

function mergeMatches(base: MatchState, selected: MatchState): MatchState {
  const merged: MatchState = { ...base }
  for (const siteKey of Object.keys(selected)) {
    const next: Partial<Record<LineId, LineMatch>> = { ...merged[siteKey] }
    for (const lineId of LINE_IDS) {
      const match = selected[siteKey]?.[lineId]
      if (match) next[lineId] = { ...next[lineId], ...match }
    }
    merged[siteKey] = next
  }
  return merged
}

const COMPOSE_BRIEF_TOOL: ToolSpec = {
  type: 'function',
  function: {
    name: 'compose_brief',
    description: 'Write the customer-facing service brief and cite the offers it relies on.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        summary: { type: 'string' },
        cited_offer_keys: { type: 'array', items: { type: 'string' } },
        caveats: { type: 'array', items: { type: 'string' } },
      },
      required: ['summary', 'cited_offer_keys', 'caveats'],
    },
  },
}

async function composeBriefWithLlm(input: NetworkRunInput, quotes: SiteQuote[]): Promise<Brief> {
  const { t } = createTranslator(input.language)
  const languageName = t('language.name')
  const businessNames = new Map(input.sites.map(({ siteKey, extract }) => [siteKey, extract.businessName]))

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `You are service_broker_front, the customer-facing agent. Write a short service brief in ${languageName} comparing the businesses. Use only the figures in the input: do not calculate, round or invent totals, prices, availability or units. Lines with in_total false are not part of the totals; say so. A null unit means the page states none; say the unit must be confirmed. Cite every offer_key you rely on. Reply only through the compose_brief tool.`,
    },
    {
      role: 'user',
      content: JSON.stringify({
        request: input.request,
        businesses: quotes.map((quote) => ({
          business: businessNames.get(quote.siteKey) ?? quote.siteKey,
          totals: quote.totals,
          missing_lines: quote.missing,
          lines: quote.lines.map((line) => ({
            offer_key: line.offerKey,
            name: line.offerName,
            unit_price: line.unitPrice,
            currency: line.currency,
            offer_unit: line.offerUnit,
            unit: line.unit,
            quantity: line.quantity,
            subtotal: line.subtotal,
            in_total: line.comparable,
            unit_assumed: line.assumedUnit,
            source_locator: translateMessage(t, line.provenance.locator),
            source_verbatim: line.provenance.verbatim,
          })),
        })),
      }),
    },
  ]

  const args = await callForcedTool({
    settings: input.settings,
    messages,
    tool: COMPOSE_BRIEF_TOOL,
    signal: input.signal,
  })

  if (!isRecord(args) || typeof args.summary !== 'string' || args.summary.trim() === '') {
    throw new Error('empty brief')
  }

  const knownKeys = new Set(quotes.flatMap((quote) => quote.lines.map((line) => line.offerKey)))
  const cited = Array.isArray(args.cited_offer_keys)
    ? args.cited_offer_keys.filter((key): key is string => typeof key === 'string' && knownKeys.has(key))
    : []
  const caveats = Array.isArray(args.caveats)
    ? args.caveats.filter((caveat): caveat is string => typeof caveat === 'string').slice(0, 6)
    : []

  return {
    summary: args.summary.trim().slice(0, 1500),
    citedOfferKeys: [...new Set(cited)],
    caveats,
    source: 'byok',
  }
}

function templateBrief(input: NetworkRunInput, quotes: SiteQuote[]): Brief {
  const { t } = createTranslator(input.language)
  const businessNames = new Map(input.sites.map(({ siteKey, extract }) => [siteKey, extract.businessName]))
  const caveats: string[] = [t('brief.verifyNote')]
  const cited: string[] = []

  const sections = quotes.map((quote) => {
    const businessName = businessNames.get(quote.siteKey) ?? quote.siteKey
    const lines = quote.lines.map((line) => {
      cited.push(line.offerKey)
      const offerName = line.offerName || t('offer.unnamed')
      if (line.assumedUnit) {
        caveats.push(t('brief.assumedUnit', { line: requestLineLabel(line.lineId, input.params[line.lineId], t) }))
      }
      if (!line.comparable) {
        caveats.push(
          t('brief.unitMismatch', {
            business: businessName,
            offer: offerName,
            unit: t(offerUnitKey(line.offerUnit)),
          }),
        )
      }
      const quantity = formatQuantity(line, t)
      const price = formatMoney(line.unitPrice, line.currency, input.language)
      const subtotal = formatMoney(line.subtotal, line.currency, input.language)
      return `- ${offerName}: ${quantity} × ${price} = ${subtotal}`
    })
    for (const lineId of quote.missing) {
      caveats.push(
        t('brief.missingRate', {
          business: businessName,
          line: requestLineLabel(lineId, input.params[lineId], t),
        }),
      )
    }
    const totals = Object.entries(quote.totals)
      .map(([currency, amount]) => formatMoney(amount, currency, input.language))
      .join(', ')
    const header = totals
      ? `${businessName}: ${t('brief.totalLabel')} ${totals}`
      : `${businessName}: ${t('brief.noRate')}`
    return [header, ...lines].join('\n')
  })

  if (input.sites.some(({ extract }) => extract.warnings.some((warning) => warning.key === 'warning.clientRendered'))) {
    caveats.push(t('brief.clientRendered'))
  }

  return {
    summary: [t('brief.intro', { request: input.request }), ...sections].join('\n\n'),
    citedOfferKeys: [...new Set(cited)],
    caveats: [...new Set(caveats)].slice(0, 6),
    source: 'template',
  }
}

function countSelections(selected: MatchState): number {
  return Object.values(selected).reduce((total, forSite) => total + Object.keys(forSite).length, 0)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}
