'use client'

import useSWR from 'swr'
import { CopyButton } from '@/components/service-bridge/copy-button'
import { fetchText } from '@/lib/fetchers'
import type { TranslationKey } from '@/src/i18n/en'
import { messageFromError } from '@/src/i18n/message'
import { useLocale } from '@/src/i18n/locale-provider'
import { translateMessage } from '@/src/i18n/translate'

const PUBLIC_FILES = [
  { path: '/agent-manifest.json', title: 'agent-manifest.json', noteKey: 'files.manifestNote' },
  { path: '/service_broker.network.json', title: 'service_broker.network.json', noteKey: 'files.networkNote' },
  { path: '/service_broker.hocon', title: 'service_broker.hocon', noteKey: 'files.hoconNote' },
  { path: '/links.json', title: 'links.json', noteKey: 'files.linksNote' },
  { path: '/agent-mcp.json', title: 'agent-mcp.json', noteKey: 'files.mcpNote' },
  { path: '/.well-known/nsdeploy.json', title: '.well-known/nsdeploy.json', noteKey: 'files.wellKnownNote' },
  { path: '/site-actions.js', title: 'site-actions.js', noteKey: 'files.siteActionsNote' },
  { path: '/bridge/bridge-actions.js', title: 'bridge/bridge-actions.js', noteKey: 'files.bridgeActionsNote' },
] as const

export function OpenWebFilesTab() {
  const { t } = useLocale()
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('files.intro')}</p>
      {PUBLIC_FILES.map((file) => (
        <OpenWebFile key={file.path} path={file.path} title={file.title} noteKey={file.noteKey} />
      ))}
    </div>
  )
}

function OpenWebFile({ path, title, noteKey }: { path: string; title: string; noteKey: TranslationKey }) {
  const { t } = useLocale()
  const { data, error, isLoading } = useSWR(path, fetchText)

  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-lg border p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-mono text-sm font-semibold break-all">{title}</h3>
          <p className="text-xs text-muted-foreground">
            {t(noteKey)}{' '}
            <a
              href={path}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-primary underline underline-offset-4"
            >
              {path}
            </a>
          </p>
        </div>
        <CopyButton text={data ?? ''} label={t('files.copy')} disabled={!data} />
      </header>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {translateMessage(t, messageFromError(error))}
        </p>
      ) : null}
      {isLoading ? <p className="text-sm text-muted-foreground">{t('files.loading')}</p> : null}
      {data ? (
        <pre className="max-h-96 overflow-auto rounded bg-muted p-3 font-mono text-xs">{data}</pre>
      ) : null}
    </article>
  )
}
