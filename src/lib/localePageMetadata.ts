/**
 * Metadata for a page that exists in several URL languages (about, contacts, legal, services,
 * portfolio). Plan: docs/architecture/locale-url-routing.md §4 «Фаза 3», «Фаза 4».
 *
 * - title / description in the URL language (caller passes them already localized)
 * - canonical on itself; hreflang (en / ru / he / x-default) + og:locale(+alternate) only while
 *   more than one language version is live — flag off → the same output as before Phase 3
 * - `openGraph` always carries images: a child `openGraph` replaces the layout one (PIT-079)
 */
import type { Metadata } from 'next'
import { buildLocaleAlternates, type SiteLocale } from '@/lib/localePath'
import { liveLocalesForPath } from '@/lib/localeRoutes'
import { defaultShareImages, ogImageFields } from '@/lib/ogImages'
import { OG_LOCALE, SITE_NAME } from '@/lib/siteMetadata'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

export type LocalePageMetadataInput = {
  /** Public EN path of the page (`/about`, `/portfolio/ember`). */
  path: string
  locale: SiteLocale
  title: string
  description: string
  /**
   * Live language versions of this page. Default: `liveLocalesForPath(path)` (flag × section).
   * Per-item pages (portfolio, services — plan §3.7) pass `liveItemLocales(path, translated)`.
   */
  liveLocales?: readonly SiteLocale[]
  /** OG / Twitter title when it differs from `<title>`. Default: `title`. */
  ogTitle?: string
  /** OG description when it differs (Twitter keeps `description`). Default: `description`. */
  ogDescription?: string
  /** Default `website`. */
  ogType?: 'website' | 'article'
  /** Share image URL. Default: logo on red (`defaultShareImages`). */
  ogImage?: string
  /** Alt of the share image. Default: `ogTitle`. */
  ogImageAlt?: string
}

export function localePageMetadata({
  path,
  locale,
  title,
  description,
  liveLocales,
  ogTitle = title,
  ogDescription = description,
  ogType = 'website',
  ogImage,
  ogImageAlt = ogTitle,
}: LocalePageMetadataInput): Metadata {
  const { openGraphImages, twitterImages } = ogImage
    ? { openGraphImages: [ogImageFields(ogImage, ogImageAlt)], twitterImages: [ogImage] }
    : defaultShareImages(ogImageAlt)
  const live = liveLocales ? [...liveLocales] : liveLocalesForPath(path)
  const multi = live.length > 1
  const alt = multi ? buildLocaleAlternates(path, live, { currentLocale: locale, origin: SITE_URL }) : null
  const url = alt ? alt.canonical : `${SITE_URL}${path}`
  const alternateLocales = live.filter((code) => code !== locale).map((code) => OG_LOCALE[code])

  return {
    title,
    description,
    alternates: alt ? { canonical: alt.canonical, languages: alt.languages } : { canonical: path },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url,
      siteName: SITE_NAME,
      type: ogType,
      ...(multi ? { locale: OG_LOCALE[locale], alternateLocale: alternateLocales } : {}),
      images: openGraphImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      images: twitterImages,
    },
  }
}
