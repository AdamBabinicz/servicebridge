import type { Message } from '@/src/i18n/message'

export type OfferUnit = 'm2' | 'hour' | 'item' | 'km' | 'unspecified'

export type SourceProvenance = {
  sourceUrl: string
  locator: Message
  verbatim: string
}

export type SiteOffer = {
  id: string
  name: string
  price: number
  currency: string
  unit: OfferUnit
  provenance: SourceProvenance
}

export type SiteExcerpt = {
  id: string
  text: string
  locator: Message
  sourceUrl: string
}

export type SiteContacts = {
  emails: string[]
  phones: string[]
  links: string[]
}

export type RobotsDecision = {
  checked: boolean
  allowed: boolean
  note: Message
}

export type SiteExtract = {
  sourceUrl: string
  businessName: string
  title: string
  description: string
  fetchedAt: string
  robots: RobotsDecision
  contacts: SiteContacts
  offers: SiteOffer[]
  excerpts: SiteExcerpt[]
  warnings: Message[]
  renderedFallback?: boolean
}

export type FetchSiteSuccess = {
  ok: true
  site: SiteExtract
}

export type FetchSiteFailure = {
  ok: false
  code: string
  robots?: RobotsDecision
  detail?: Record<string, string | number>
}

export type FetchSiteResponse = FetchSiteSuccess | FetchSiteFailure
