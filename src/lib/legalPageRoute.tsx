/**
 * Shared route body for `/privacy`, `/terms`, `/accessibility` (+ `/ru|he/…`, Phase 3 of
 * docs/architecture/locale-url-routing.md). The three page files only pick the page id.
 */
import React from 'react'
import type { Metadata } from 'next'
import LegalPageClient from '@/app/(frontend)/[locale]/legal/LegalPageClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import { getCachedLegalPage } from '@/lib/legalPages.server'
import { tLegal, type LegalPageId } from '@/lib/legalPages'
import { isSiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'
import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'

export async function legalPageMetadata(
  pageId: LegalPageId,
  params: LocaleRouteParams,
): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  const page = await getCachedLegalPage(pageId)
  return localePageMetadata({
    path: `/${page.slug}`,
    locale,
    title: `${tLegal(page.title, locale)} | Erythro.ai`,
    description: tLegal(page.metaDescription, locale),
  })
}

/**
 * EN: SSR `en`, locale hydrates client-side (as before). RU/HE: SSR in the URL language.
 * Must not call cookies()/headers() (ISR, PIT-056).
 */
export async function LegalPageRoute({
  pageId,
  params,
}: {
  pageId: LegalPageId
  params: LocaleRouteParams
}) {
  const locale = await requireRouteLocale(params, `/${pageId}`)
  const [content, page] = await Promise.all([getCachedSiteContent(), getCachedLegalPage(pageId)])

  return locale === 'en' ? (
    <LegalPageClient initialLocale="en" content={content} page={page} clientHydratePrefs />
  ) : (
    <LegalPageClient initialLocale={locale} content={content} page={page} pathLocale={locale} />
  )
}
