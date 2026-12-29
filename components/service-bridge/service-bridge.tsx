'use client'

import { useEffect, useRef, useState } from 'react'
import { AiSettingsDialog } from '@/components/service-bridge/ai-settings-dialog'
import { AgentChatPanel } from '@/components/service-bridge/agent-chat-panel'
import { AppHeader } from '@/components/service-bridge/app-header'
import { RequestPanel } from '@/components/service-bridge/request-panel'
import { SourcesPanel } from '@/components/service-bridge/sources-panel'
import { WorkbenchTabs } from '@/components/service-bridge/workbench-tabs'
import { useAiSettings } from '@/hooks/use-ai-settings'
import { useWorkbench, type Workbench } from '@/hooks/use-workbench'
import { isByokConfigured } from '@/lib/ai-settings'
import { LINE_IDS } from '@/lib/quote'

declare global {
  interface Window {
    __serviceBridgeActions?: {
      getState: () => Record<string, unknown>
      analyzeUrl: (url: string) => Promise<Record<string, unknown>>
      updateRequest: (args: { request?: string; primaryQuantity?: number; secondaryQuantity?: number }) => Record<string, unknown>
    }
  }
}

export function ServiceBridge() {
  const { settings, save } = useAiSettings()
  const workbench = useWorkbench(settings)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const workbenchRef = useRef<Workbench>(workbench)
  useEffect(() => { workbenchRef.current = workbench })

  useEffect(() => {
    window.__serviceBridgeActions = {
      getState: () => {
        const wb = workbenchRef.current
        return {
          ok: true,
          service: 'ServiceBridge',
          language: wb.language,
          partnerLink: 'https://lingo-bridge-271272218381.us-central1.run.app',
          request: wb.request,
          params: wb.params,
          sites: wb.sites.map((site) => ({
            siteKey: site.siteKey,
            businessName: site.extract.businessName,
            sourceUrl: site.extract.sourceUrl,
            offers: site.extract.offers,
          })),
          quotes: wb.quotes,
        }
      },
      analyzeUrl: async (url: string) => workbenchRef.current.analyzeUrlDirect(url),
      updateRequest: (args) => {
        const wb = workbenchRef.current
        let nextRequest = wb.request
        if (typeof args.request === 'string' && args.request.trim()) {
          nextRequest = args.request.trim()
          wb.setRequest(nextRequest)
        }
        const nextParams = { ...wb.params }
        if (typeof args.primaryQuantity === 'number' && Number.isFinite(args.primaryQuantity) && args.primaryQuantity >= 0) {
          nextParams[LINE_IDS[0]] = { ...nextParams[LINE_IDS[0]], quantity: args.primaryQuantity }
          wb.updateParams(LINE_IDS[0], { quantity: args.primaryQuantity })
        }
        if (typeof args.secondaryQuantity === 'number' && Number.isFinite(args.secondaryQuantity) && args.secondaryQuantity >= 0) {
          nextParams[LINE_IDS[1]] = { ...nextParams[LINE_IDS[1]], quantity: args.secondaryQuantity }
          wb.updateParams(LINE_IDS[1], { quantity: args.secondaryQuantity })
        }
        return { ok: true, request: nextRequest, params: nextParams }
      },
    }
    return () => {
      delete window.__serviceBridgeActions
    }
  }, [])

  return (
    <div className="flex min-h-dvh w-full flex-col overflow-x-clip">
      <AppHeader byokActive={isByokConfigured(settings)} onOpenSettings={() => setSettingsOpen(true)} />
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 md:p-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <SourcesPanel workbench={workbench} />
          <RequestPanel workbench={workbench} />
        </div>
        <div className='flex min-w-0 flex-col gap-6'>
          <WorkbenchTabs workbench={workbench} />
          <AgentChatPanel settings={settings} />
        </div>
      </main>
      <AiSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} settings={settings} onSave={save} />
    </div>
  )
}
