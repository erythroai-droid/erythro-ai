import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import AboutClient from './AboutClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import { aboutPage, tAbout } from '@/lib/aboutPage'
import { isSiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/about`): SSR `en`, locale hydrates client-side from cookie/browser (as before).
 * RU/HE (`/ru/about`, `/he/about`, behind LOCALE_ROUTES): SSR in the URL language.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

const PATH = `/${aboutPage.slug}`

type Props = { params: LocaleRouteParams }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  return localePageMetadata({
    path: PATH,
    locale,
    title: `${tAbout(aboutPage.title, locale)} | Erythro.ai`,
    description: tAbout(aboutPage.metaDescription, locale),
  })
}

export default async function AboutPage({ params }: Props) {
  const locale = await requireRouteLocale(params, PATH)
  const content = await getCachedSiteContent()

  return locale === 'en' ? (
    <AboutClient initialLocale="en" content={content} clientHydratePrefs />
  ) : (
    <AboutClient initialLocale={locale} content={content} pathLocale={locale} />
  )
}
