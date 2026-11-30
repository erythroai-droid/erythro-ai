/**
 * Metadata for a simple page that exists in several URL languages (about, contacts, legal).
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 3».
 *
 * - title / description in the URL language (caller passes them already localized)
 * - canonical on itself; hreflang (en / ru / he / x-default) + og:locale(+alternate) only while
 *   more than one language version is live — flag off → the same output as before Phase 3
 * - `openGraph` always carries images: a child `openGraph` replaces the layout one (PIT-079)
 */
import type { Metadata } from 'next'
import { buildLocaleAlternates, type SiteLocale } from '@/lib/localePath'
import { liveLocalesForPath } from '@/lib/localeRoutes'
import { defaultShareImages } from '@/lib/ogImages'
import { OG_LOCALE, SITE_NAME } from '@/lib/siteMetadata'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

export type LocalePageMetadataInput = {
  /** Public EN path of the page (`/about`, `/privacy`). */
  path: string
  locale: SiteLocale
  title: string
  description: string
}

export function localePageMetadata({
  path,
  locale,
  title,
  description,
}: LocalePageMetadataInput): Metadata {
  const { openGraphImages, twitterImages } = defaultShareImages(title)
  const live = liveLocalesForPath(path)
  const multi = live.length > 1
  const alt = multi ? buildLocaleAlternates(path, live, { currentLocale: locale, origin: SITE_URL }) : null
  const url = alt ? alt.canonical : `${SITE_URL}${path}`
  const alternateLocales = live.filter((code) => code !== locale).map((code) => OG_LOCALE[code])

  return {
    title,
    description,
    alternates: alt ? { canonical: alt.canonical, languages: alt.languages } : { canonical: path },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      type: 'website',
      ...(multi ? { locale: OG_LOCALE[locale], alternateLocale: alternateLocales } : {}),
      images: openGraphImages,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: twitterImages,
    },
  }
}
