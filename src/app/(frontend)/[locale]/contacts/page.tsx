import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import ContactsClient from './ContactsClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import { contactsPage, tContacts } from '@/lib/contactsPage'
import { isSiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/contacts`): SSR `en`, locale hydrates client-side from cookie/browser (as before).
 * RU/HE (`/ru/contacts`, `/he/contacts`, behind LOCALE_ROUTES): SSR in the URL language.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

const PATH = `/${contactsPage.slug}`

type Props = { params: LocaleRouteParams }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  return localePageMetadata({
    path: PATH,
    locale,
    title: `${tContacts(contactsPage.title, locale)} | Erythro.ai`,
    description: tContacts(contactsPage.metaDescription, locale),
  })
}

export default async function ContactsPage({ params }: Props) {
  const locale = await requireRouteLocale(params, PATH)
  const content = await getCachedSiteContent()

  return locale === 'en' ? (
    <ContactsClient initialLocale="en" content={content} clientHydratePrefs />
  ) : (
    <ContactsClient initialLocale={locale} content={content} pathLocale={locale} />
  )
}
