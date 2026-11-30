/**
 * Site-wide (home) title / description / Open Graph defaults per locale.
 * Shared by the `[locale]` root layout and the home page, so the home page can extend the
 * layout's Open Graph (Next replaces `openGraph` wholesale, it does not deep-merge).
 * CMS "Site Settings" → SEO overrides title / description / OG image when filled.
 */
import type { Metadata } from 'next'
import type { SiteLocale } from '@/lib/localePath'

export const SITE_NAME = 'Erythro.ai'

export const SITE_TITLES: Record<SiteLocale, string> = {
  en: 'Erythro.ai - digital agency',
  ru: 'Erythro.ai — цифровое агентство',
  he: 'Erythro.ai - סוכנות דיגיטל',
}

export const SITE_DESCRIPTIONS: Record<SiteLocale, string> = {
  en: 'Erythro.ai is a digital agency building high-performance websites, brand identity, and AI automation — from strategy to launch.',
  ru: 'Erythro.ai — цифровое агентство: высокопроизводительные сайты, брендинг и AI-автоматизация бизнес-процессов. От стратегии до запуска.',
  he: 'Erythro.ai היא סוכנות דיגיטל לבניית אתרים בעלי ביצועים גבוהים, מיתוג ואוטומציה מבוססת בינה מלאכותית — מאסטרטגיה ועד השקה.',
}

/** `og:locale` values (language_TERRITORY). */
export const OG_LOCALE: Record<SiteLocale, string> = {
  en: 'en_US',
  ru: 'ru_RU',
  he: 'he_IL',
}

type SeoOverrides = {
  title?: Partial<Record<string, string>> | null
  description?: Partial<Record<string, string>> | null
}

export function siteTitle(locale: SiteLocale, seo?: SeoOverrides): string {
  return seo?.title?.[locale] || SITE_TITLES[locale]
}

export function siteDescription(locale: SiteLocale, seo?: SeoOverrides): string {
  return seo?.description?.[locale] || SITE_DESCRIPTIONS[locale]
}

export type SiteOpenGraphInput = {
  locale: SiteLocale
  title: string
  description: string
  /** Path or absolute URL of the page (resolved against `metadataBase`). */
  url: string
  ogImage: string
  /** Other live language versions of this page → `og:locale:alternate`. */
  alternateLocales?: readonly SiteLocale[]
}

/** Open Graph block of the layout / home page. Field order kept stable (EN HTML unchanged). */
export function siteOpenGraph(input: SiteOpenGraphInput): NonNullable<Metadata['openGraph']> {
  const alternate = (input.alternateLocales ?? [])
    .filter((locale) => locale !== input.locale)
    .map((locale) => OG_LOCALE[locale])
  return {
    type: 'website',
    siteName: SITE_NAME,
    title: input.title,
    description: input.description,
    url: input.url,
    locale: OG_LOCALE[input.locale],
    ...(alternate.length ? { alternateLocale: alternate } : {}),
    images: [
      {
        url: input.ogImage,
        width: 1200,
        height: 630,
        alt: input.title,
      },
    ],
  }
}
