'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { ConsentCard } from '@/components/service-bridge/consent-card'
import { CopyButton } from '@/components/service-bridge/copy-button'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { TraceEvent, Workbench } from '@/hooks/use-workbench'
import type { AgentName, TraceStatus } from '@/lib/agent-network'
import { loadDeclaredPartner, localizeWithRuntimePartner, type PartnerDescriptor } from '@/lib/runtime-peer'
import type { TranslationKey } from '@/src/i18n/en'
import { message } from '@/src/i18n/message'
import { useLocale } from '@/src/i18n/locale-provider'
import { preventPolishOrphans, translateMessage } from '@/src/i18n/translate'

const TRACE_STATUS_KEYS: Record<TraceStatus, TranslationKey> = {
  running: 'trace.status.running',
  done: 'trace.status.done',
  skipped: 'trace.status.skipped',
  error: 'trace.status.error',
}

const AGENT_LABEL_KEYS: Record<AgentName, TranslationKey> = {
  site_extractor: 'agent.siteExtractor',
  quote_calculator: 'agent.quoteCalculator',
  service_broker: 'agent.serviceBroker',
  lingo_bridge: 'agent.lingoBridge',
}

export function TraceTab({ workbench }: { workbench: Workbench }) {
  const { t } = useLocale()
  const { data: partner, error: partnerError } = useSWR<PartnerDescriptor | null>('declared-partner', loadDeclaredPartner)
  const [consentOpen, setConsentOpen] = useState(false)
  const [callingPeer, setCallingPeer] = useState(false)
  const [localized, setLocalized] = useState<{ label: string; text: string } | null>(null)

  async function handleAllow() {
    if (!partner || !workbench.brief) return
    setConsentOpen(false)
    setCallingPeer(true)
    workbench.emit({
      agent: 'lingo_bridge',
      status: 'running',
      message: message('trace.lingoCalling', { label: partner.label }),
    })
    try {
      const outcome = await localizeWithRuntimePartner({
        partnerUrl: partner.networkUrl,
        summary: workbench.brief.summary,
        targetLanguage: workbench.language === 'en' ? 'pl' : 'en',
        settings: workbench.aiSettings,
        onConsent: async () => 'allow',
      })
      if (outcome.ok) {
        setLocalized({ label: outcome.brand, text: outcome.text })
        workbench.emit({
          agent: 'lingo_bridge',
          status: 'done',
          message: message('trace.lingoDone', { label: outcome.brand }),
        })
      } else if (outcome.kind === 'needsKey') {
        workbench.emit({
          agent: 'lingo_bridge',
          status: 'skipped',
          message: message('trace.lingoNeedsKey', { label: outcome.brand || partner.label }),
        })
      } else {
        workbench.emit({
          agent: 'lingo_bridge',
          status: 'error',
          message: message('trace.lingoFailed', { label: outcome.brand || partner.label, reason: outcome.reason }),
        })
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown runtime error'
      workbench.emit({
        agent: 'lingo_bridge',
        status: 'error',
        message: message('trace.lingoFailed', { label: partner.label, reason }),
      })
    } finally {
      setCallingPeer(false)
    }
  }

  function handleDecline() {
    workbench.emit({ agent: 'lingo_bridge', status: 'skipped', message: message('trace.consentDeclined') })
    setConsentOpen(false)
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="trace-heading" className="flex flex-col gap-3">
        <h2 id="trace-heading" className="text-sm font-semibold">
          {t('trace.heading')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('trace.intro')}</p>
        {workbench.trace.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('trace.empty')}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {workbench.trace.map((event) => (
              <TraceRow key={event.id} event={event} />
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="peer-heading" className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 id="peer-heading" className="text-sm font-semibold">
          {t('trace.peerHeading')}
        </h2>
        {partnerError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('trace.linksError')}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {partner ? t('trace.peerPolicy', { purpose: t('trace.peerPurpose') }) : t('trace.peerLoading')}
          </p>
        )}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={!partner || !workbench.brief || callingPeer}
            onClick={() => setConsentOpen(true)}
          >
            {callingPeer ? t('trace.requestingLocalization') : t('trace.requestLocalization')}
          </Button>
        </div>
        {!workbench.brief ? <p className="text-xs text-muted-foreground">{t('trace.runFirst')}</p> : null}
        {consentOpen && partner && workbench.brief ? (
          <ConsentCard
            peer={{ label: partner.label, origin: partner.origin, purpose: t('trace.peerPurpose') }}
            summary={workbench.brief.summary}
            targetLanguage={workbench.language === 'en' ? 'pl' : 'en'}
            onAllow={handleAllow}
            onDecline={handleDecline}
          />
        ) : null}
        {localized ? (
          <div className="flex flex-col gap-2 rounded-md border bg-muted p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">{t('trace.localizedHeading', { label: localized.label })}</span>
              <CopyButton text={localized.text} label={t('files.copy')} />
            </div>
            <p className="whitespace-pre-wrap break-words">{workbench.language === 'en' ? preventPolishOrphans(localized.text) : localized.text}</p>
          </div>
        ) : null}
      </section>
    </div>
  )
}

function TraceRow({ event }: { event: TraceEvent }) {
  const { t } = useLocale()
  const variant = event.status === 'error' ? 'destructive' : event.status === 'done' ? 'default' : 'outline'
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium break-words">{t(AGENT_LABEL_KEYS[event.agent])}</span>
        <Badge variant={variant}>{t(TRACE_STATUS_KEYS[event.status])}</Badge>
        <time className="ml-auto font-mono text-xs text-muted-foreground" dateTime={event.at}>
          {event.at}
        </time>
      </div>
      <p className="break-words">{translateMessage(t, event.message)}</p>
    </li>
  )
}
