import React from 'react'
import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import { heroStillSrc } from '@/lib/heroImage'
import { buildLocaleAlternates, isSiteLocale } from '@/lib/localePath'
import { routableLocales } from '@/lib/localeRoutes'
import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (layout, not-found, or CMS loaders).
 * EN (`/`): SSR `en`, locale hydrates client-side from cookie/browser (as before).
 * RU/HE (`/ru`, `/he`, behind LOCALE_ROUTES): SSR in the URL language, never overridden.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

type Props = { params: LocaleRouteParams }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  const available = routableLocales()
  // Flag off: keep the EN home exactly as before (canonical `/` from the layout, no hreflang).
  if (available.length < 2) return {}
  const alt = buildLocaleAlternates('/', available, { currentLocale: locale })
  return {
    alternates: { canonical: alt.canonical, languages: alt.languages },
  }
}

export default async function HomePage({ params }: Props) {
  const locale = await requireRouteLocale(params, '/')
  const content = await getCachedSiteContent()
  const mobileHero = content.hero.backgroundImageMobile
  const heroPreload = mobileHero ? heroStillSrc(mobileHero) : null

  return (
    <>
      {/*
        LCP preload: same absolute CDN URL as <img src> (PIT-058).
        One asset serves mobile still + desktop video poster.
      */}
      {heroPreload ? (
        <link
          rel="preload"
          as="image"
          href={heroPreload}
          type="image/webp"
          fetchPriority="high"
        />
      ) : null}
      {locale === 'en' ? (
        <HomeClient initialLocale="en" content={content} clientHydratePrefs />
      ) : (
        <HomeClient initialLocale={locale} content={content} pathLocale={locale} />
      )}
    </>
  )
}
