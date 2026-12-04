import { requireRouteLocale } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import ServiceClient from './ServiceClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import {
  getAllServiceSlugsCms,
  getCachedPortfolioProjectCards,
  getServicePageBySlug,
} from '@/lib/cmsPages'
import { getAllServiceSlugs, tLocale, type ServicePage } from '@/lib/servicePages'
import { SERVICE_SLUG_ALIASES, relatedCasesForService } from '@/lib/internalLinks'
import { isSiteLocale, localePath, type SiteLocale } from '@/lib/localePath'
import {
  liveItemLocales,
  ownText,
  portfolioProjectLocales,
  serviceLocales,
} from '@/lib/localeContent'
import { localePageMetadata } from '@/lib/localePageMetadata'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/services/{slug}`): SSR `en`, locale/theme hydrate client-side (as before).
 * RU/HE (`/ru/services/{slug}`, behind LOCALE_ROUTES): SSR in the URL language; only when the
 * service has its own copy in that language (plan §3.7), otherwise 404.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

const SECTION = '/services'

const SERVICES_WORD: Record<SiteLocale, string> = {
  en: 'Services',
  ru: 'Услуги',
  he: 'שירותים',
}

interface ServicePageProps {
  params: Promise<{ locale: string; slug: string }>
}

export async function generateStaticParams() {
  try {
    const slugs = await getAllServiceSlugsCms()
    if (slugs.length) return slugs.map((slug) => ({ slug }))
  } catch {
    /* fall through */
  }
  return getAllServiceSlugs().map((slug) => ({ slug }))
}

/** Title / description in the URL language. EN keeps the historical fallbacks (`tLocale`). */
function serviceSeo(service: ServicePage, locale: SiteLocale) {
  const pick = (field: ServicePage['seoTitle']) =>
    locale === 'en' ? tLocale(field, locale) : ownText(field, locale)
  const customTitle = pick(service.seoTitle)
  const customDescription = pick(service.seoDescription)
  const pageTitle = pick(service.title)
  return {
    title: customTitle || `${pageTitle} | ${SERVICES_WORD[locale]} | Erythro.ai`,
    description: customDescription || pick(service.summary),
    ogTitle: customTitle || `${pageTitle} | Erythro.ai`,
  }
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { locale, slug } = await params
  const service = await getServicePageBySlug(slug)

  if (!service || !isSiteLocale(locale) || !serviceLocales(service).includes(locale)) {
    return {
      title: 'Service not found | Erythro.ai',
    }
  }

  const path = `${SECTION}/${service.slug}`
  const { title, description, ogTitle } = serviceSeo(service, locale)
  // Main service pages use logo on red until a dedicated OG asset is provided.
  return localePageMetadata({
    path,
    locale,
    title,
    description,
    ogTitle,
    liveLocales: liveItemLocales(path, serviceLocales(service)),
  })
}

export default async function ServiceDetailPage({ params }: ServicePageProps) {
  const locale = await requireRouteLocale(params, SECTION)
  const { slug } = await params
  const aliasTarget = SERVICE_SLUG_ALIASES[slug]
  if (aliasTarget) permanentRedirect(localePath(locale, `${SECTION}/${aliasTarget}`))

  const service = await getServicePageBySlug(slug)

  if (!service) notFound()
  // Plan §3.7: no EN fallback under /ru, /he.
  if (!serviceLocales(service).includes(locale)) notFound()

  const [content, projectCards] = await Promise.all([
    getCachedSiteContent(),
    getCachedPortfolioProjectCards().catch(() => []),
  ])
  const relatedCases = relatedCasesForService(service.slug, projectCards).map((p) => ({
    slug: p.slug,
    title: p.title,
    locales: portfolioProjectLocales(p),
  }))

  return locale === 'en' ? (
    <ServiceClient
      initialLocale="en"
      content={content}
      service={service}
      relatedCases={relatedCases}
      clientHydratePrefs
    />
  ) : (
    <ServiceClient
      initialLocale={locale}
      content={content}
      service={service}
      relatedCases={relatedCases}
      pathLocale={locale}
    />
  )
}
