import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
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
import { getAllServiceSlugs, tLocale } from '@/lib/servicePages'
import { SERVICE_SLUG_ALIASES, relatedCasesForService } from '@/lib/internalLinks'
import { defaultShareImages } from '@/lib/ogImages'

const DEFAULT_LOCALE = 'en'
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree. Locale/theme hydrate client-side (PIT-056).
 */
export const dynamic = 'force-static'
export const revalidate = 3600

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

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { slug } = await params
  const service = await getServicePageBySlug(slug)

  if (!service) {
    return {
      title: 'Service not found | Erythro.ai',
    }
  }

  // ISR HTML is locale-agnostic (SSR as EN). Client hydrates NEXT_LOCALE / storage.
  const locale = DEFAULT_LOCALE
  const customTitle = tLocale(service.seoTitle, locale)
  const customDescription = tLocale(service.seoDescription, locale)
  const pageTitle = tLocale(service.title, locale)
  const title = customTitle || `${pageTitle} | Services | Erythro.ai`
  const summary = customDescription || tLocale(service.summary, locale)
  const url = `${SITE_URL}/services/${service.slug}`
  const ogTitle = customTitle || `${pageTitle} | Erythro.ai`
  // Main service pages use logo on red until a dedicated OG asset is provided.
  const { openGraphImages, twitterImages } = defaultShareImages(ogTitle)

  return {
    title,
    description: summary,
    alternates: {
      canonical: `/services/${service.slug}`,
    },
    openGraph: {
      title: ogTitle,
      description: summary,
      url,
      siteName: 'Erythro.ai',
      type: 'website',
      images: openGraphImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: summary,
      images: twitterImages,
    },
  }
}

export default async function ServiceDetailPage({ params }: ServicePageProps) {
  await requireRouteLocale(params, '/services')
  const { slug } = await params
  const aliasTarget = SERVICE_SLUG_ALIASES[slug]
  if (aliasTarget) permanentRedirect(`/services/${aliasTarget}`)

  const service = await getServicePageBySlug(slug)

  if (!service) notFound()

  const [content, projectCards] = await Promise.all([
    getCachedSiteContent(),
    getCachedPortfolioProjectCards().catch(() => []),
  ])
  const relatedCases = relatedCasesForService(service.slug, projectCards).map((p) => ({
    slug: p.slug,
    title: p.title,
  }))

  return (
    <ServiceClient
      initialLocale={DEFAULT_LOCALE}
      content={content}
      service={service}
      relatedCases={relatedCases}
      clientHydratePrefs
    />
  )
}
