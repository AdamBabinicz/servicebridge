'use client'

import { useId, useState, type FormEvent } from 'react'
import { selectClassName } from '@/components/service-bridge/field-classes'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isValidBaseUrl, normalizeAiSettings, normalizeApiKey, normalizeOtariEndpoint, PROVIDER_PRESETS, type AiSettings, type ProviderId } from '@/lib/ai-settings'
import { useLocale } from '@/src/i18n/locale-provider'

type AiSettingsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: AiSettings
  onSave: (next: AiSettings) => Promise<void>
}

export function AiSettingsDialog({ open, onOpenChange, settings, onSave }: AiSettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <SettingsForm settings={settings} onSave={onSave} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

type SettingsFormProps = {
  settings: AiSettings
  onSave: (next: AiSettings) => Promise<void>
  onDone: () => void
}

/** Mounts when the dialog opens, so its fields always start from the stored settings. */
function SettingsForm({ settings, onSave, onDone }: SettingsFormProps) {
  const { t } = useLocale()
  const ids = {
    provider: useId(),
    baseUrl: useId(),
    model: useId(),
    apiKey: useId(),
    error: useId(),
  }
  const [provider, setProvider] = useState<ProviderId>(settings.provider)
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl)
  const [model, setModel] = useState(settings.model)
  const [apiKey, setApiKey] = useState(settings.apiKey)
  const [hasEndpointError, setHasEndpointError] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  function selectProvider(next: ProviderId) {
    setProvider(next)
    if (next !== 'custom') {
      setBaseUrl(normalizeOtariEndpoint(PROVIDER_PRESETS[next].baseUrl, apiKey))
      setModel(PROVIDER_PRESETS[next].model)
    }
  }

  async function persist(next: AiSettings) {
    setIsSaving(true)
    try {
      await onSave(next)
      onDone()
    } finally {
      setIsSaving(false)
    }
  }

  function handleApiKeyChange(raw: string) {
    const cleanKey = normalizeApiKey(raw)
    setApiKey(cleanKey)
    setBaseUrl((current) => normalizeOtariEndpoint(current, cleanKey))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = normalizeAiSettings({ provider, baseUrl, model, apiKey })
    if (normalized.baseUrl && !isValidBaseUrl(normalized.baseUrl)) {
      setHasEndpointError(true)
      return
    }
    setHasEndpointError(false)
    await persist(normalized)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t('settings.title')}</DialogTitle>
        <DialogDescription>{t('settings.description')}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.provider}>{t('settings.provider')}</Label>
        <select
          id={ids.provider}
          className={selectClassName}
          value={provider}
          onChange={(event) => selectProvider(event.target.value as ProviderId)}
        >
          {(Object.keys(PROVIDER_PRESETS) as ProviderId[]).map((id) => (
            <option key={id} value={id}>
              {t(PROVIDER_PRESETS[id].labelKey)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.baseUrl}>{t('settings.endpoint')}</Label>
        <Input
          id={ids.baseUrl}
          type="url"
          placeholder={t('settings.endpointPlaceholder')}
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          aria-describedby={hasEndpointError ? ids.error : undefined}
          aria-invalid={hasEndpointError ? true : undefined}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.model}>{t('settings.model')}</Label>
        <Input id={ids.model} value={model} onChange={(event) => setModel(event.target.value)} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.apiKey}>{t('settings.apiKey')}</Label>
        <Input
          id={ids.apiKey}
          data-agent-check="key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={apiKey}
          onChange={(event) => handleApiKeyChange(event.target.value)}
        />
      </div>

      {hasEndpointError ? (
        <p id={ids.error} role="alert" className="text-sm text-destructive">
          {t('settings.invalidEndpoint')}
        </p>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={isSaving || apiKey.length === 0}
          onClick={() => {
            setApiKey('')
            void persist(normalizeAiSettings({ provider, baseUrl, model, apiKey: '' }))
          }}
        >
          {t('settings.clear')}
        </Button>
        <Button type="submit" data-agent-check="key-save" disabled={isSaving}>
          {isSaving ? t('settings.saving') : t('settings.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
