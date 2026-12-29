'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isByokConfigured, normalizeAiSettings, type AiSettings } from '@/lib/ai-settings'
import { PARTNER_REQUEST_PREVIEW_LIMIT } from '@/lib/runtime-peer'
import { useLocale } from '@/src/i18n/locale-provider'

type ConsentInfo = {
  kind?: string
  peerLabel?: string
  peerOrigin?: string
  requestText?: string
}

type RuntimeEngine = {
  onConsent: ((info: ConsentInfo) => Promise<string>) | null
  loadTop: () => Promise<unknown>
  runTurn: (userText: string) => Promise<{ text?: string }>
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

type ChatEntry = {
  id: number
  role: 'user' | 'assistant' | 'error'
  text: string
}

type PendingConsent = {
  info: ConsentInfo
  resolve: (decision: 'allow' | 'decline') => void
}


export function AgentChatPanel({ settings }: { settings: AiSettings }) {
  const { t } = useLocale()
  const headingId = useId()
  const inputId = useId()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatEntry[]>([])
  const [sending, setSending] = useState(false)
  const [pendingConsent, setPendingConsent] = useState<PendingConsent | null>(null)
  const nextId = useRef(0)
  const engineRef = useRef<{ key: string; engine: RuntimeEngine } | null>(null)

  const appendMessage = (role: ChatEntry['role'], text: string) => {
    nextId.current += 1
    setMessages((previous) => [...previous, { id: nextId.current, role, text }])
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || sending) return

    setInput('')
    appendMessage('user', trimmed)

    if (!isByokConfigured(settings)) {
      const state = typeof window !== 'undefined' ? window.__serviceBridgeActions?.getState() : undefined
      const sites = Array.isArray(state?.sites) ? state.sites.length : 0
      appendMessage('assistant', t('agentChat.zeroKeyNotice') + ' (Loaded sites: ' + sites + ')')
      return
    }

    setSending(true)
    try {
      const normalized = normalizeAiSettings(settings)
      const settingsKey = JSON.stringify([normalized.baseUrl, normalized.model, normalized.apiKey])
      let engine = engineRef.current?.key === settingsKey ? engineRef.current.engine : null
      if (!engine) {
        const originUrl = window.location.origin
        const runtimeUrl = originUrl + '/runtime/index.js'
        const mod = (await import(/* webpackIgnore: true */ runtimeUrl)) as RuntimeModule
        engine = new mod.Engine({
          originUrl,
          sandboxWorkerUrl: originUrl + '/runtime/sandbox-worker.js',
          byokKey: normalized.apiKey,
          routerOverride: normalized.baseUrl,
          modelOverride: normalized.model,
        })
        await engine.loadTop()
        engineRef.current = { key: settingsKey, engine }
      }
      engine.onConsent = (info) =>
        new Promise<'allow' | 'decline'>((resolve) => {
          setPendingConsent({ info, resolve })
        })
      const result = await engine.runTurn(trimmed)
      appendMessage('assistant', (result?.text || '').trim() || 'Done.')
    } catch (error) {
      appendMessage('error', error instanceof Error ? error.message : t('errors.networkFailed'))
    } finally {
      setPendingConsent(null)
      setSending(false)
    }
  }

  function resolveConsent(decision: 'allow' | 'decline') {
    if (!pendingConsent) return
    const current = pendingConsent
    setPendingConsent(null)
    current.resolve(decision)
  }

  return (
    <section
      aria-labelledby={headingId}
      className='flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs md:p-5'
    >
      <div className='flex flex-col gap-1'>
        <h2 id={headingId} className='text-sm font-semibold'>
          {t('agentChat.heading')}
        </h2>
        <p className='text-xs text-muted-foreground'>{t('agentChat.description')}</p>
      </div>

      {messages.length === 0 ? (
        <p className='text-xs text-muted-foreground'>{t('agentChat.empty')}</p>
      ) : (
        <ol className='flex max-h-80 flex-col gap-2 overflow-y-auto'>
          {messages.map((entry) => (
            <li
              key={entry.id}
              className={
                entry.role === 'error'
                  ? 'rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive'
                  : entry.role === 'user'
                    ? 'rounded-md border bg-muted p-2.5 text-sm'
                    : 'rounded-md border bg-background p-2.5 text-sm'
              }
            >
              <span className='mb-1 block text-xs font-medium text-muted-foreground'>
                {entry.role === 'user' ? t('agentChat.userLabel') : t('agentChat.assistantLabel')}
              </span>
              <p className='whitespace-pre-wrap break-words'>{entry.text}</p>
            </li>
          ))}
        </ol>
      )}

      {pendingConsent ? (
        <div
          role='group'
          aria-label={t('agentChat.consentHeading')}
          className='flex flex-col gap-2 rounded-lg border bg-muted p-3 text-sm'
        >
          <p className='font-semibold'>{t('agentChat.consentHeading')}</p>
          <p className='text-xs'>
            {t('agentChat.consentOrigin')}{' '}
            <code className='font-mono break-all'>
              {pendingConsent.info.peerOrigin || pendingConsent.info.peerLabel || 'external'}
            </code>
          </p>
          {pendingConsent.info.requestText ? (
            <div className='flex flex-col gap-1'>
              <p className='text-xs text-muted-foreground'>{t('agentChat.consentPreview')}</p>
              <pre className='overflow-x-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap break-all'>
                {pendingConsent.info.requestText.slice(0, PARTNER_REQUEST_PREVIEW_LIMIT)}
              </pre>
            </div>
          ) : null}
          <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
            <Button type='button' variant='ghost' data-d='decline' onClick={() => resolveConsent('decline')}>
              {t('agentChat.consentDecline')}
            </Button>
            <Button type='button' onClick={() => resolveConsent('allow')}>
              {t('agentChat.consentAllow')}
            </Button>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className='flex flex-col gap-2 sm:flex-row sm:items-end'>
        <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
          <Label htmlFor={inputId}>{t('agentChat.inputLabel')}</Label>
          <Input
            id={inputId}
            data-agent-check='input'
            placeholder={t('agentChat.placeholder')}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={sending}
          />
        </div>
        <Button type='submit' data-agent-check='send' disabled={sending}>
          {sending ? t('agentChat.sending') : t('agentChat.send')}
        </Button>
      </form>
    </section>
  )
}
