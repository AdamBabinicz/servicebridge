'use client'

import { useEffect, useRef, useState } from 'react'
import {
  computeQuotes,
  runServiceNetwork,
  type AgentName,
  type Brief,
  type SiteInput,
  type TraceStatus,
} from '@/lib/agent-network'
import { isByokConfigured, type AiSettings } from '@/lib/ai-settings'
import {
  activeLines,
  DEFAULT_PARAMS,
  type LineId,
  type LineMatch,
  type MatchState,
  type QuoteParams,
  type RequestLine,
} from '@/lib/quote'
import { siteFailureMessage } from '@/lib/site-errors'
import type { FetchSiteResponse, SiteExtract } from '@/lib/types'
import { INTL_LOCALES, type Language } from '@/src/i18n/config'
import { useLocale } from '@/src/i18n/locale-provider'
import { AppError, message, messageFromError, type Message } from '@/src/i18n/message'
import { createTranslator, translateMessage } from '@/src/i18n/translate'

export type SourceEntry = {
  id: string
  label: string
  url: string | null
  html: string | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  extract: SiteExtract | null
  error: Message | null
}

export type TraceEvent = {
  id: number
  agent: AgentName
  status: TraceStatus
  message: Message
  at: string
}

type TraceInput = { agent: AgentName; status: TraceStatus; message: Message }

type NetworkRun = {
  signature: string
  brief: Brief
}

type SitePayload = { url: string } | { html: string; label: string }

async function requestSite(payload: SitePayload): Promise<SiteExtract> {
  let response: Response
  try {
    response = await fetch('/api/fetch-site', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new AppError(message('errors.unreachable'))
  }

  let data: FetchSiteResponse
  try {
    data = (await response.json()) as FetchSiteResponse
  } catch {
    throw new AppError(message('errors.badResponse', { status: response.status }))
  }

  if (!data.ok) throw new AppError(siteFailureMessage(data.code, data.detail))
  return data.site
}

/** Changes to any of these inputs make a previous network run stale. */
function signatureOf(
  sites: SiteInput[],
  request: string,
  params: QuoteParams,
  matches: MatchState,
  language: Language,
): string {
  return JSON.stringify({
    sites: sites.map((site) => [site.siteKey, site.extract.sourceUrl]),
    request,
    params,
    matches,
    language,
  })
}

function toAbsoluteUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

function toSiteInputs(list: SourceEntry[]): SiteInput[] {
  return list.flatMap((source) =>
    source.status === 'ready' && source.extract ? [{ siteKey: source.id, extract: source.extract }] : [],
  )
}

export function useWorkbench(settings: AiSettings) {
  const { t, locale } = useLocale()
  const [sources, setSources] = useState<SourceEntry[]>([])
  const [urlDraft, setUrlDraft] = useState('')
  const [requestOverride, setRequestOverride] = useState<string | null>(null)
  const request = requestOverride ?? t('request.defaultText')
  const [params, setParams] = useState<QuoteParams>(DEFAULT_PARAMS)
  const [matches, setMatches] = useState<MatchState>({})
  const [languageOverride, setLanguageOverride] = useState<Language | null>(null)
  const language = languageOverride ?? locale
  const [privateNote, setPrivateNote] = useState('')
  const [trace, setTrace] = useState<TraceEvent[]>([])
  const [networkRun, setNetworkRun] = useState<NetworkRun | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [notice, setNotice] = useState<Message | null>(null)
  const sourceCounter = useRef(0)
  const traceCounter = useRef(0)
  const sourcesRef = useRef<SourceEntry[]>(sources)
  useEffect(() => {
    sourcesRef.current = sources
  }, [sources])

  const emit = (event: TraceInput) => {
    traceCounter.current += 1
    const next: TraceEvent = {
      id: traceCounter.current,
      at: new Date().toLocaleTimeString(INTL_LOCALES[locale]),
      ...event,
    }
    setTrace((previous) => [...previous, next])
  }

  const nextSourceId = () => {
    sourceCounter.current += 1
    return `S${sourceCounter.current}`
  }

  const createUrlSource = (url: string): SourceEntry => ({
    id: nextSourceId(),
    label: url,
    url,
    html: null,
    status: 'idle',
    extract: null,
    error: null,
  })

  const addUrl = (raw: string) => {
    const url = toAbsoluteUrl(raw)
    if (!url) return
    if (sources.some((source) => source.url === url)) {
      setNotice(message('sources.alreadyAdded'))
      return
    }
    setNotice(null)
    const entry = createUrlSource(url)
    setSources((previous) => [...previous, entry])
  }

  /** Adds the URL typed in the input, so analysis can proceed without pressing Add first. */
  const queueDraftUrl = (): SourceEntry | null => {
    const url = toAbsoluteUrl(urlDraft)
    setUrlDraft('')
    if (!url || sources.some((source) => source.url === url)) return null
    const entry = createUrlSource(url)
    setSources((previous) => [...previous, entry])
    return entry
  }

  const addPaste = (html: string, label: string) => {
    if (!html.trim()) return
    setNotice(null)
    const id = nextSourceId()
    const cleanLabel = label.trim() || t('sources.pastedDefaultLabel', { id })
    setSources((previous) => [
      ...previous,
      { id, label: cleanLabel, url: null, html, status: 'idle', extract: null, error: null },
    ])
  }

  const removeSource = (id: string) => {
    setSources((previous) => previous.filter((source) => source.id !== id))
  }

  /** Analyses the given sources and returns them with their outcomes applied. */
  const fetchSources = async (targets: SourceEntry[]): Promise<SourceEntry[]> => {
    if (targets.length === 0) return []

    const targetIds = new Set(targets.map((target) => target.id))
    setSources((previous) =>
      previous.map((source) => (targetIds.has(source.id) ? { ...source, status: 'loading', error: null } : source)),
    )

    const outcomes = new Map<string, Partial<SourceEntry>>()
    await Promise.all(
      targets.map(async (target) => {
        emit({ agent: 'site_extractor', status: 'running', message: message('trace.fetching', { label: target.label }) })
        try {
          const extract = await requestSite(
            target.url ? { url: target.url } : { html: target.html ?? '', label: target.label },
          )
          outcomes.set(target.id, { status: 'ready', extract, error: null })
          const robotsNote = extract.robots.checked
            ? message(extract.robots.allowed ? 'trace.robotsAllows' : 'trace.robotsDisallows')
            : message('trace.pastedNoRobots')
          emit({
            agent: 'site_extractor',
            status: 'done',
            message: message('trace.siteDone', {
              name: extract.businessName,
              count: extract.offers.length,
              robots: robotsNote,
            }),
          })
        } catch (error) {
          const reason = messageFromError(error, 'errors.analysisFailed')
          outcomes.set(target.id, { status: 'error', error: reason })
          emit({
            agent: 'site_extractor',
            status: 'error',
            message: message('trace.siteFailed', { label: target.label, reason }),
          })
        }
      }),
    )

    const applyOutcome = (source: SourceEntry): SourceEntry => {
      const outcome = outcomes.get(source.id)
      return outcome ? { ...source, ...outcome } : source
    }
    setSources((previous) => previous.map(applyOutcome))
    return targets.map(applyOutcome)
  }

  const analyze = async () => {
    setNotice(null)
    const draft = queueDraftUrl()
    const targets = [...sources.filter((source) => source.status !== 'ready'), ...(draft ? [draft] : [])]
    await fetchSources(targets)
  }

  const analyzeUrlDirect = async (
    rawUrl: string,
  ): Promise<{ ok: true; site: SiteExtract } | { ok: false; reason: string }> => {
    const url = toAbsoluteUrl(rawUrl)
    if (!url) {
      return { ok: false, reason: createTranslator(locale, { plainText: true }).t('errors.invalid_url') }
    }
    const existing = sourcesRef.current.find((source) => source.url === url)
    if (existing?.status === 'ready' && existing.extract) {
      return { ok: true, site: existing.extract }
    }
    const targetId = existing?.id ?? nextSourceId()
    const targetEntry: SourceEntry = existing
      ? { ...existing, status: 'loading', error: null }
      : { id: targetId, label: url, url, html: null, status: 'loading', extract: null, error: null }
    setSources((previous) =>
      existing
        ? previous.map((source) => (source.id === targetId ? targetEntry : source))
        : [...previous, targetEntry],
    )
    emit({ agent: 'site_extractor', status: 'running', message: message('trace.fetching', { label: url }) })
    try {
      const extract = await requestSite({ url })
      setSources((previous) =>
        previous.map((source) =>
          source.id === targetId ? { ...source, status: 'ready', extract, error: null } : source,
        ),
      )
      const robotsNote = extract.robots.checked
        ? message(extract.robots.allowed ? 'trace.robotsAllows' : 'trace.robotsDisallows')
        : message('trace.pastedNoRobots')
      emit({
        agent: 'site_extractor',
        status: 'done',
        message: message('trace.siteDone', {
          name: extract.businessName,
          count: extract.offers.length,
          robots: robotsNote,
        }),
      })
      return { ok: true, site: extract }
    } catch (error) {
      const reasonMsg = messageFromError(error, 'errors.analysisFailed')
      setSources((previous) =>
        previous.map((source) =>
          source.id === targetId ? { ...source, status: 'error', error: reasonMsg } : source,
        ),
      )
      emit({ agent: 'site_extractor', status: 'error', message: message('trace.siteFailed', { label: url, reason: reasonMsg }) })
      return { ok: false, reason: translateMessage(createTranslator(locale, { plainText: true }).t, reasonMsg) }
    }
  }

  const sites = toSiteInputs(sources)

  const signature = signatureOf(sites, request, params, matches, language)
  const isFresh = networkRun !== null && networkRun.signature === signature
  const brief = isFresh && networkRun ? networkRun.brief : null
  const quotes = computeQuotes({ sites, request, params, matches })

  const runNetwork = async () => {
    setNotice(null)
    setIsRunning(true)
    try {
      const draft = queueDraftUrl()
      const pending = [...sources.filter((source) => source.status !== 'ready'), ...(draft ? [draft] : [])]
      const analysed = pending.length > 0 ? await fetchSources(pending) : []
      const outcomeById = new Map(analysed.map((source) => [source.id, source]))
      const updatedSources = [
        ...sources.map((source) => outcomeById.get(source.id) ?? source),
        ...(draft ? [outcomeById.get(draft.id) ?? draft] : []),
      ]
      const readySites = toSiteInputs(updatedSources)
      if (readySites.length === 0) {
        setNotice(message('errors.needSites'))
        return
      }

      const result = await runServiceNetwork({
        mode: isByokConfigured(settings) ? 'byok' : 'deterministic',
        settings,
        sites: readySites,
        request,
        params,
        matches,
        language,
        emit,
      })
      setMatches(result.matches)
      setNetworkRun({
        signature: signatureOf(readySites, request, params, result.matches, language),
        brief: result.brief,
      })
    } catch (error) {
      setNotice(messageFromError(error, 'errors.networkFailed'))
    } finally {
      setIsRunning(false)
    }
  }

  const updateParams = (lineId: LineId, patch: Partial<RequestLine>) => {
    setParams((previous) => {
      const next = { ...previous }
      next[lineId] = { ...previous[lineId], ...patch }
      return next
    })
  }

  const updateMatch = (siteKey: string, lineId: LineId, patch: LineMatch) => {
    setMatches((previous) => {
      const siteMatches = { ...previous[siteKey] }
      siteMatches[lineId] = { ...siteMatches[lineId], ...patch }
      return { ...previous, [siteKey]: siteMatches }
    })
  }

  const setLanguage = (next: Language) => setLanguageOverride(next)

  return {
    sources,
    sites,
    request,
    setRequest: setRequestOverride,
    urlDraft,
    setUrlDraft,
    params,
    updateParams,
    lineIds: activeLines(params),
    matches,
    updateMatch,
    quotes,
    language,
    setLanguage,
    privateNote,
    setPrivateNote,
    trace,
    emit,
    brief,
    addUrl,
    addPaste,
    removeSource,
    analyze,
    analyzeUrlDirect,
    runNetwork,
    isRunning,
    notice,
    byokActive: isByokConfigured(settings),
    aiSettings: settings,
  }
}

export type Workbench = ReturnType<typeof useWorkbench>
