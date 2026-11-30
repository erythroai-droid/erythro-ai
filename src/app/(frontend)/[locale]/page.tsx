import React from 'react'
import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { getCachedSeoSettings, getCachedSiteContent } from '@/lib/getSiteContent'
import { heroStillSrc } from '@/lib/heroImage'
import { buildLocaleAlternates, isSiteLocale, localePath, type SiteLocale } from '@/lib/localePath'
import { liveLocalesForPath } from '@/lib/localeRoutes'
import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import { DEFAULT_OG_IMAGE } from '@/lib/ogImages'
import { siteDescription, siteOpenGraph, siteTitle } from '@/lib/siteMetadata'
import { buildWebPageSchema } from '@/lib/brandSchema'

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
  const available = liveLocalesForPath('/')
  // Flag off: keep the EN home exactly as before (canonical `/` from the layout, no hreflang).
  if (available.length < 2) return {}
  const alt = buildLocaleAlternates('/', available, { currentLocale: locale })
  // Next replaces `openGraph` wholesale → rebuild the layout's block + og:locale:alternate.
  const seo = await getCachedSeoSettings()
  const title = siteTitle(locale, seo)
  return {
    alternates: { canonical: alt.canonical, languages: alt.languages },
    openGraph: siteOpenGraph({
      locale,
      title,
      description: siteDescription(locale, seo),
      url: localePath(locale, '/'),
      ogImage: seo.ogImage || DEFAULT_OG_IMAGE,
      alternateLocales: available,
    }),
  }
}

/** WebPage JSON-LD for this language version (`inLanguage`, language URL, translations). */
async function HomeWebPageJsonLd({ locale }: { locale: SiteLocale }) {
  const seo = await getCachedSeoSettings()
  const available = liveLocalesForPath('/')
  const { canonical, languages } = buildLocaleAlternates('/', available, { currentLocale: locale })
  const schema = buildWebPageSchema({
    url: canonical,
    name: siteTitle(locale, seo),
    description: siteDescription(locale, seo),
    locale,
    translations: available.length > 1 ? languages : undefined,
  })
  if (!schema) return null
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({ '@context': 'https://schema.org', ...schema }),
      }}
    />
  )
}

export default async function HomePage({ params }: Props) {
  const locale = await requireRouteLocale(params, '/')
  const content = await getCachedSiteContent()
  const mobileHero = content.hero.backgroundImageMobile
  const heroPreload = mobileHero ? heroStillSrc(mobileHero) : null

  return (
    <>
      <HomeWebPageJsonLd locale={locale} />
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
