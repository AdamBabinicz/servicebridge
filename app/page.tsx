import { ServiceBridge } from '@/components/service-bridge/service-bridge'
import { LocaleProvider } from '@/src/i18n/locale-provider'

export default function Page() {
  return (
    <LocaleProvider>
      <ServiceBridge />
    </LocaleProvider>
  )
}
