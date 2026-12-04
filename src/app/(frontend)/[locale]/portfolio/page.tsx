import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import PortfolioClient from './PortfolioClient'
import { getCachedShellSiteContent } from '@/lib/getSiteContent'
import {
  getCachedPortfolioCategories,
  getCachedPortfolioProjectCards,
} from '@/lib/cmsPages'
import { buildPortfolioFilters } from '@/lib/portfolioProjects'
import { isSiteLocale, type SiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/portfolio`): SSR `en`, shell CMS + locale hydrate client-side (as before).
 * RU/HE (`/ru/portfolio`, `/he/portfolio`, behind LOCALE_ROUTES): SSR in the URL language;
 * cards of cases without a translation link to their EN page (plan §3.7).
 */
export const dynamic = 'force-static'
export const revalidate = 3600

const PATH = '/portfolio'

const PORTFOLIO_SEO: Record<
  SiteLocale,
  { title: string; description: string; ogDescription: string }
> = {
  en: {
    title: 'Portfolio: Websites, AI Agents & CRM in Israel | Erythro.ai',
    description:
      'Projects built end-to-end — AI agents, CRM systems, websites, and digital products by Erythro.ai.',
    ogDescription: 'Projects built end-to-end by Erythro.ai.',
  },
  ru: {
    title: 'Портфолио: сайты, AI-агенты и CRM в Израиле | Erythro.ai',
    description:
      'Проекты под ключ — AI-агенты, CRM-системы, сайты и цифровые продукты от Erythro.ai.',
    ogDescription: 'Проекты под ключ от Erythro.ai.',
  },
  he: {
    title: 'תיק עבודות: אתרים, סוכני AI ו-CRM בישראל | Erythro.ai',
    description:
      'פרויקטים מקצה לקצה — סוכני AI, מערכות CRM, אתרים ומוצרים דיגיטליים מבית Erythro.ai.',
    ogDescription: 'פרויקטים מקצה לקצה מבית Erythro.ai.',
  },
}

type Props = { params: LocaleRouteParams }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  const seo = PORTFOLIO_SEO[locale]
  // Child openGraph replaces layout OG — must include images (PIT-079).
  // Without this, messengers scrape the first project card (e.g. La Scala).
  return localePageMetadata({
    path: PATH,
    locale,
    title: seo.title,
    description: seo.description,
    ogDescription: seo.ogDescription,
  })
}

export default async function PortfolioPage({ params }: Props) {
  const locale = await requireRouteLocale(params, PATH)
  const [content, projects, categoryFilters] = await Promise.all([
    getCachedShellSiteContent(),
    getCachedPortfolioProjectCards(),
    getCachedPortfolioCategories(),
  ])

  const filters = buildPortfolioFilters(categoryFilters)

  return locale === 'en' ? (
    <PortfolioClient
      initialLocale="en"
      content={content}
      projects={projects}
      filters={filters}
      clientHydratePrefs
    />
  ) : (
    <PortfolioClient
      initialLocale={locale}
      content={content}
      projects={projects}
      filters={filters}
      pathLocale={locale}
    />
  )
}
