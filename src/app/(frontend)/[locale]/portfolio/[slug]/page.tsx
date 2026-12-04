import { requireRouteLocale } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProjectClient from './ProjectClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import {
  getAllPortfolioSlugsCms,
  getCachedPortfolioProjects,
  getPortfolioProjectBySlug,
} from '@/lib/cmsPages'
import { getAllPortfolioSlugs, tLocale, type PortfolioProject } from '@/lib/portfolioProjects'
import { ogImageForPortfolioProject } from '@/lib/ogImages'
import { isSiteLocale, type SiteLocale } from '@/lib/localePath'
import { liveItemLocales, ownText, portfolioProjectLocales } from '@/lib/localeContent'
import { localePageMetadata } from '@/lib/localePageMetadata'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/portfolio/{slug}`): SSR `en`, locale/theme hydrate client-side (as before).
 * RU/HE (`/ru/portfolio/{slug}`, behind LOCALE_ROUTES): SSR in the URL language; only when the
 * case has its own copy in that language (plan §3.7), otherwise 404.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

const SECTION = '/portfolio'

const PORTFOLIO_WORD: Record<SiteLocale, string> = {
  en: 'Portfolio',
  ru: 'Портфолио',
  he: 'תיק עבודות',
}

interface ProjectPageProps {
  params: Promise<{ locale: string; slug: string }>
}

export async function generateStaticParams() {
  try {
    const slugs = await getAllPortfolioSlugsCms()
    if (slugs.length) return slugs.map((slug) => ({ slug }))
  } catch {
    /* fall through */
  }
  return getAllPortfolioSlugs().map((slug) => ({ slug }))
}

/** Title / description in the URL language. EN keeps the historical fallbacks (`tLocale`). */
function projectSeo(project: PortfolioProject, locale: SiteLocale) {
  if (locale === 'en') {
    const title = tLocale(project.title, locale)
    const seoTitle = tLocale(project.seoTitle, locale)
    return {
      title,
      metaTitle: seoTitle || `${title} | ${PORTFOLIO_WORD.en} | Erythro.ai`,
      metaDescription: tLocale(project.seoDescription, locale) || tLocale(project.summary, locale),
      ogTitle: seoTitle || `${title} | Erythro.ai`,
    }
  }
  const title = ownText(project.title, locale)
  const seoTitle = ownText(project.seoTitle, locale)
  // The CMS mapper fills a missing RU/HE summary with the EN one — never show that under /ru, /he.
  const summary = ownText(project.summary, locale)
  const ownSummary = summary && summary !== ownText(project.summary, 'en') ? summary : ''
  return {
    title,
    metaTitle: seoTitle || `${title} | ${PORTFOLIO_WORD[locale]} | Erythro.ai`,
    metaDescription:
      ownText(project.seoDescription, locale) || ownSummary || ownText(project.description, locale),
    ogTitle: seoTitle || `${title} | Erythro.ai`,
  }
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { locale, slug } = await params
  const project = await getPortfolioProjectBySlug(slug)

  if (!project || !isSiteLocale(locale) || !portfolioProjectLocales(project).includes(locale)) {
    return {
      title: 'Project not found | Erythro.ai',
    }
  }

  const path = `${SECTION}/${project.slug}`
  const { title, metaTitle, metaDescription, ogTitle } = projectSeo(project, locale)
  return localePageMetadata({
    path,
    locale,
    title: metaTitle,
    description: metaDescription,
    ogTitle,
    ogType: 'article',
    ogImage: ogImageForPortfolioProject(project.slug, project.hero.src),
    ogImageAlt: title,
    liveLocales: liveItemLocales(path, portfolioProjectLocales(project)),
  })
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const locale = await requireRouteLocale(params, SECTION)
  const { slug } = await params

  const project = await getPortfolioProjectBySlug(slug)
  if (!project) notFound()
  // Plan §3.7: no EN fallback under /ru, /he.
  if (!portfolioProjectLocales(project).includes(locale)) notFound()

  const [content, projects] = await Promise.all([
    getCachedSiteContent(),
    getCachedPortfolioProjects(),
  ])

  const index = projects.findIndex((p) => p.slug === project.slug)
  const prevProject =
    index > 0 ? projects[index - 1] : projects.length > 1 ? projects[projects.length - 1] : null
  const nextProject =
    index >= 0 && index < projects.length - 1
      ? projects[index + 1]
      : projects.length > 1
        ? projects[0]
        : null

  const toNeighbor = (p: (typeof projects)[number] | null) =>
    p ? { slug: p.slug, title: p.title, locales: portfolioProjectLocales(p) } : null

  return locale === 'en' ? (
    <ProjectClient
      initialLocale="en"
      content={content}
      project={project}
      prev={toNeighbor(prevProject)}
      next={toNeighbor(nextProject)}
      clientHydratePrefs
    />
  ) : (
    <ProjectClient
      initialLocale={locale}
      content={content}
      project={project}
      prev={toNeighbor(prevProject)}
      next={toNeighbor(nextProject)}
      pathLocale={locale}
    />
  )
}
