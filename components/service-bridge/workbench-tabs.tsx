'use client'

import { OpenWebFilesTab } from '@/components/service-bridge/open-files-tab'
import { QuotesTab } from '@/components/service-bridge/quotes-tab'
import { TraceTab } from '@/components/service-bridge/trace-tab'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Workbench } from '@/hooks/use-workbench'
import { useLocale } from '@/src/i18n/locale-provider'

export function WorkbenchTabs({ workbench }: { workbench: Workbench }) {
  const { t } = useLocale()
  return (
    <section aria-label={t('tabs.label')} className="min-w-0 rounded-xl border bg-card p-4 shadow-xs md:p-5">
      <Tabs defaultValue="quotes" className="flex flex-col gap-4">
        <TabsList className="w-full flex-wrap justify-start">
          <TabsTrigger value="quotes">{t('tabs.quotes')}</TabsTrigger>
          <TabsTrigger value="trace">{t('tabs.trace')}</TabsTrigger>
          <TabsTrigger value="files">{t('tabs.files')}</TabsTrigger>
        </TabsList>
        <TabsContent value="quotes">
          <QuotesTab workbench={workbench} />
        </TabsContent>
        <TabsContent value="trace">
          <TraceTab workbench={workbench} />
        </TabsContent>
        <TabsContent value="files">
          <OpenWebFilesTab />
        </TabsContent>
      </Tabs>
    </section>
  )
}
