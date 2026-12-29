'use client'

import { useId, useState } from 'react'
import { CopyButton } from '@/components/service-bridge/copy-button'
import { selectClassName } from '@/components/service-bridge/field-classes'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { SiteInput } from '@/lib/agent-network'
import { buildInquiryDraft, buildMailtoHref } from '@/lib/inquiry'
import type { SiteQuote } from '@/lib/quote'
import type { Language } from '@/src/i18n/config'
import { useLocale } from '@/src/i18n/locale-provider'
import { cn } from '@/lib/utils'

type InquiryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  site: SiteInput
  quote: SiteQuote
  language: Language
  privateNote: string
}

/** Mounted only for the selected site, so drafts reset per business. Nothing is sent automatically. */
export function InquiryDialog({ open, onOpenChange, site, quote, language, privateNote }: InquiryDialogProps) {
  const { t } = useLocale()
  const ids = { note: useId(), reviewed: useId(), includePrivate: useId(), recipient: useId() }
  const [includePrivateNote, setIncludePrivateNote] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [editedBody, setEditedBody] = useState<string | null>(null)

  const emails = site.extract.contacts.emails
  const [selectedEmail, setSelectedEmail] = useState<string>(emails[0] ?? '')
  const contactEmail = emails.includes(selectedEmail) ? selectedEmail : (emails[0] ?? null)
  const draft = buildInquiryDraft({
    language,
    businessName: site.extract.businessName,
    sourceUrl: site.extract.sourceUrl,
    contactEmail,
    quote,
    privateNote,
    includePrivateNote,
  })
  const body = editedBody ?? draft.body
  const mailto = buildMailtoHref({ ...draft, body })
  const copyText = `${draft.subject}\n\n${body}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('inquiry.title', { business: site.extract.businessName })}</DialogTitle>
          <DialogDescription>{t('inquiry.description')}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {contactEmail ? null : (
            <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">
              {t('inquiry.noEmail')}
            </p>
          )}
          {emails.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={ids.recipient} className="text-sm font-medium">
                {t('inquiry.recipient')}
              </label>
              <select
                id={ids.recipient}
                className={selectClassName}
                value={contactEmail ?? ''}
                onChange={(event) => setSelectedEmail(event.target.value)}
              >
                {emails.map((email) => (
                  <option key={email} value={email}>
                    {email}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <label htmlFor={ids.includePrivate} className="flex items-center gap-2 text-sm">
            <input
              id={ids.includePrivate}
              type="checkbox"
              checked={includePrivateNote}
              onChange={(event) => {
                setIncludePrivateNote(event.target.checked)
                setEditedBody(null)
              }}
              disabled={privateNote.trim().length === 0}
            />
            {t('inquiry.includePrivate')}
          </label>

          <label htmlFor={ids.note} className="text-sm font-medium">
            {t('inquiry.draftLabel')}
          </label>
          <textarea
            id={ids.note}
            rows={12}
            className="rounded-lg border border-input bg-background p-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            value={body}
            onChange={(event) => setEditedBody(event.target.value)}
          />

          <label htmlFor={ids.reviewed} className="flex items-start gap-2 text-sm">
            <input
              id={ids.reviewed}
              type="checkbox"
              className="mt-1"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            {t('inquiry.reviewed')}
          </label>
        </div>

        <DialogFooter>
          <CopyButton text={copyText} label={t('inquiry.copy')} disabled={!reviewed} />
          {mailto && reviewed ? (
            <a href={mailto} className={cn(buttonVariants({ variant: 'default' }))}>
              {t('inquiry.openMail')}
            </a>
          ) : (
            <Button type="button" disabled>
              {t('inquiry.openMail')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
