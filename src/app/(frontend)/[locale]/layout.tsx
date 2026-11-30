import React from 'react'
import type { Metadata, Viewport } from 'next'
import { getCachedSeoSettings } from '@/lib/getSiteContent'
import { heebo, inter, interCyrillic, interLatinFamily, robotoMono } from '@/lib/fonts'
import AnalyticsBootstrap from '@/components/AnalyticsBootstrap'
import AnalyticsLoader from '@/components/AnalyticsLoader'
import StructuredData from '@/components/StructuredData'
import SplashHost from '@/components/SplashHost'
import NavigationTopLoader from '@/components/NavigationTopLoader'
import SkipToContent from '@/components/SkipToContent'
import { LOCALE_BOOTSTRAP_SCRIPT, THEME_BOOTSTRAP_SCRIPT } from '@/lib/sitePrefs'
import { SPLASH_SKIP_BOOTSTRAP_SCRIPT } from '@/lib/splash'
import { DEFAULT_OG_IMAGE } from '@/lib/ogImages'
import { isSiteLocale, localePath, type SiteLocale } from '@/lib/localePath'
import { localeStaticParams, type LocaleRouteParams } from '@/lib/routeLocale'
import './styles.css'

/**
 * Root layout of the marketing site. Language comes from the `[locale]` path segment:
 * EN URLs are rewritten to `/en/…` by the proxy (public URL unchanged); `/ru|he/…` exist only
 * when `LOCALE_ROUTES` + section readiness allow (src/lib/localeRoutes.ts).
 * Pages that can be static use ISR (1h; CMS Save busts cache).
 */
export const revalidate = 3600

/** EN always; RU/HE only when the flag is on (baked at build). */
export function generateStaticParams() {
  return localeStaticParams()
}

type Locale = SiteLocale

/**
 * Never notFound() here: a root layout has no 404 boundary above it (NoFallbackError → 500).
 * Unknown values (dot paths that skip the proxy) render as `en`; pages 404 via requireRouteLocale.
 */
async function layoutLocale(params: LocaleRouteParams): Promise<Locale> {
  const { locale } = await params
  return isSiteLocale(locale) ? locale : 'en'
}

const SITE_NAME = 'Erythro.ai'

const SITE_TITLES: Record<Locale, string> = {
  en: 'Erythro.ai - digital agency',
  ru: 'Erythro.ai — цифровое агентство',
  he: 'Erythro.ai - סוכנות דיגיטל',
}

// Used to resolve absolute URLs for Open Graph / canonical. Override in prod
// via NEXT_PUBLIC_SITE_URL (e.g. https://erythro.ai).
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

const DESCRIPTIONS: Record<Locale, string> = {
  en: 'Erythro.ai is a digital agency building high-performance websites, brand identity, and AI automation — from strategy to launch.',
  ru: 'Erythro.ai — цифровое агентство: высокопроизводительные сайты, брендинг и AI-автоматизация бизнес-процессов. От стратегии до запуска.',
  he: 'Erythro.ai היא סוכנות דיגיטל לבניית אתרים בעלי ביצועים גבוהים, מיתוג ואוטומציה מבוססת בינה מלאכותית — מאסטרטגיה ועד השקה.',
}

const OG_LOCALE: Record<Locale, string> = {
  en: 'en_US',
  ru: 'ru_RU',
  he: 'he_IL',
}

const KEYWORDS = [
  'Erythro.ai',
  'digital agency',
  'web development',
  'web design',
  'branding',
  'AI automation',
  'AI agents',
  'Next.js',
  'UI/UX',
  'Эритро.ай',
  'цифровое агентство',
  'разработка сайтов',
  'брендинг',
  'AI автоматизация',
  'איריתרו',
  'סוכנות דיגיטל',
  'פיתוח אתרים',
  'עיצוב ומיתוג',
  'אוטומציה AI',
]


export const viewport: Viewport = {
  themeColor: '#0d0d0d',
  width: 'device-width',
  initialScale: 1,
}

export async function generateMetadata({
  params,
}: {
  params: LocaleRouteParams
}): Promise<Metadata> {
  // EN output unchanged. No cookies() — locale comes from the path so the layout stays ISR.
  const locale = await layoutLocale(params)
  const homePath = localePath(locale, '/')

  // SEO is editable from the Payload "Site Settings" global; fall back to
  // the static values below when a field is left empty (or DB is unavailable).
  const seo = await getCachedSeoSettings()
  const title = seo.title?.[locale] || SITE_TITLES[locale]
  const description = seo.description?.[locale] || DESCRIPTIONS[locale]
  // Prefer CMS OG when set; otherwise logo on red (same asset as DEFAULT_OG_IMAGE).
  const ogImage = seo.ogImage || DEFAULT_OG_IMAGE

  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    applicationName: SITE_NAME,
    keywords: KEYWORDS,
    authors: [{ name: SITE_NAME }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    alternates: {
      canonical: homePath,
    },
    manifest: '/images/favicon/site.webmanifest',
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/images/favicon/favicon.ico', sizes: 'any' },
        { url: '/images/favicon/favicon_32x32.svg', type: 'image/svg+xml' },
        { url: '/images/favicon/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
        { url: '/images/favicon/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      ],
      apple: [
        { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
        { url: '/images/favicon/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      ],
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: homePath,
      locale: OG_LOCALE[locale],
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    verification: {
      google: 'YPeQiGKCZE7HbtVPrL9NhkfiYe01eJ4FXheHGa93sAY',
    },
  }
}

export default async function RootLayout(props: {
  children: React.ReactNode
  params: LocaleRouteParams
}) {
  const { children } = props
  const locale = await layoutLocale(props.params)

  // Do not read theme/locale cookies here — that forces Dynamic SSR for every
  // page under (frontend). lang/dir come from the path; on EN URLs the bootstrap
  // script may still switch them to the cookie/browser locale (client-only, as before).
  const fontVars = [inter.variable, interCyrillic.variable, heebo.variable, robotoMono.variable]
    .filter(Boolean)
    .join(' ')

  return (
    <html
      lang={locale}
      dir={locale === 'he' ? 'rtl' : 'ltr'}
      className={fontVars}
      style={{ '--font-inter-latin': interLatinFamily } as React.CSSProperties}
      suppressHydrationWarning
    >
      <head>
        <AnalyticsBootstrap />
        <link rel="preconnect" href="https://challenges.cloudflare.com" />
        <link rel="describedby" href="/llms.txt" type="text/plain" />
        <link rel="alternate" type="text/markdown" href="/" />
      </head>
      <body>
        <StructuredData />
        <script
          id="theme-bootstrap"
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }}
        />
        <script
          id="locale-bootstrap"
          dangerouslySetInnerHTML={{ __html: LOCALE_BOOTSTRAP_SCRIPT }}
        />
        <script
          id="splash-skip-bootstrap"
          dangerouslySetInnerHTML={{ __html: SPLASH_SKIP_BOOTSTRAP_SCRIPT }}
        />
        <AnalyticsLoader />
        <SkipToContent locale={locale} />
        <SplashHost />
        <NavigationTopLoader />
        <main id="main-content">{children}</main>
      </body>
    </html>
  )
}
