'use client'

import { useId, useState } from 'react'
import { OpenWebFilesTab } from '@/components/service-bridge/open-files-tab'
import { QuotesTab } from '@/components/service-bridge/quotes-tab'
import { TraceTab } from '@/components/service-bridge/trace-tab'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Workbench } from '@/hooks/use-workbench'
import { useLocale } from '@/src/i18n/locale-provider'

type TabValue = 'quotes' | 'trace' | 'files'

export function WorkbenchTabs({ workbench }: { workbench: Workbench }) {
  const { t } = useLocale()
  const baseId = useId()
  const [activeTab, setActiveTab] = useState<TabValue>('quotes')
  const tabId = (tab: TabValue) => `${baseId}-tab-${tab}`
  const panelId = (tab: TabValue) => `${baseId}-panel-${tab}`

  return (
    <section aria-label={t('tabs.label')} className='min-w-0 rounded-xl border bg-card p-4 shadow-xs md:p-5'>
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as TabValue)}
        className='flex flex-col gap-4'
      >
        <TabsList className='w-full flex-wrap justify-start'>
          <TabsTrigger
            value='quotes'
            id={tabId('quotes')}
            aria-controls={activeTab === 'quotes' ? panelId('quotes') : undefined}
          >
            {t('tabs.quotes')}
          </TabsTrigger>
          <TabsTrigger
            value='trace'
            id={tabId('trace')}
            aria-controls={activeTab === 'trace' ? panelId('trace') : undefined}
          >
            {t('tabs.trace')}
          </TabsTrigger>
          <TabsTrigger
            value='files'
            id={tabId('files')}
            aria-controls={activeTab === 'files' ? panelId('files') : undefined}
          >
            {t('tabs.files')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value='quotes' id={panelId('quotes')} aria-labelledby={tabId('quotes')}>
          <QuotesTab workbench={workbench} />
        </TabsContent>
        <TabsContent value='trace' id={panelId('trace')} aria-labelledby={tabId('trace')}>
          <TraceTab workbench={workbench} />
        </TabsContent>
        <TabsContent value='files' id={panelId('files')} aria-labelledby={tabId('files')}>
          <OpenWebFilesTab />
        </TabsContent>
      </Tabs>
    </section>
  )
}
