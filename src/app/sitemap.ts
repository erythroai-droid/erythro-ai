import type { MetadataRoute } from 'next'
import { getAllOrderSlugs, isNonSitemapOrderSlug } from '@/lib/orderPlans'
import { getAllPortfolioSlugs } from '@/lib/portfolioProjects'
import { getAllServiceSlugs } from '@/lib/servicePages'
import {
  getAuditPageLastModified,
  getBlogSitemapEntries,
  getLegalSitemapEntries,
  getOrderSitemapEntries,
  getPortfolioSitemapEntries,
  getServiceSitemapEntries,
  getSiteSettingsLastModified,
  maxLastModified,
} from '@/lib/sitemapEntries'
import { BLOG_PAGE_SIZE, blogIndexHref, blogPageCount } from '@/lib/blogPosts'
import { canonicalSiteOrigin } from '@/lib/vercelHost'
import { absoluteLocaleUrl, buildLocaleAlternates } from '@/lib/localePath'
import { liveLocalesForPath } from '@/lib/localeRoutes'

export const revalidate = 3600

const SITE_URL = canonicalSiteOrigin()

const CORE_PATHS = [
  { path: '/', changeFrequency: 'weekly' as const, priority: 1 },
  { path: '/portfolio', changeFrequency: 'weekly' as const, priority: 0.9 },
  { path: '/blog', changeFrequency: 'weekly' as const, priority: 0.85 },
  { path: '/contacts', changeFrequency: 'monthly' as const, priority: 0.7 },
  { path: '/audit', changeFrequency: 'monthly' as const, priority: 0.75 },
  { path: '/about', changeFrequency: 'monthly' as const, priority: 0.7 },
] as const

function loc(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path}`
}

type SitemapEntry = MetadataRoute.Sitemap[number]
type PathEntry = Omit<SitemapEntry, 'url'> & { path: string }

/**
 * One `<url>` per live language version of each path, each carrying the full hreflang set
 * (`xhtml:link` en / ru / he / x-default). Flag off or section not ready → just the EN URL,
 * exactly as before (no `alternates`). Plan: docs/architecture/locale-url-routing.md §2, §4.
 *
 * Phase 4 (portfolio) / Phase 5 (blog): pass only locales that have a real translation (§3.7)
 * instead of relying on section readiness alone.
 */
export function withLocaleVersions(rows: readonly PathEntry[]): MetadataRoute.Sitemap {
  const out: MetadataRoute.Sitemap = []
  for (const { path, ...rest } of rows) {
    const locales = liveLocalesForPath(path)
    if (locales.length < 2) {
      out.push({ url: loc(path), ...rest })
      continue
    }
    const { languages } = buildLocaleAlternates(path, locales, { origin: SITE_URL })
    for (const locale of locales) {
      out.push({
        url: absoluteLocaleUrl(locale, path, SITE_URL),
        ...rest,
        alternates: { languages },
      })
    }
  }
  return out
}

/** Always-200 fallback when CMS/DB throws (PIT-085). */
export function staticSitemapFallback(): MetadataRoute.Sitemap {
  return withLocaleVersions([
    ...CORE_PATHS.map((row) => ({
      path: row.path,
      changeFrequency: row.changeFrequency,
      priority: row.priority,
    })),
    ...getAllServiceSlugs().map((slug) => ({
      path: `/services/${slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...getAllPortfolioSlugs().map((slug) => ({
      path: `/portfolio/${slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...getAllOrderSlugs().filter((slug) => !isNonSitemapOrderSlug(slug)).map((slug) => ({
      path: `/order/${slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    ...['/privacy', '/terms', '/accessibility'].map((path) => ({
      path,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ])
}

async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
  const [services, portfolio, blog, orders, legal, auditLastMod, siteSettingsLastMod] =
    await Promise.all([
      getServiceSitemapEntries(),
      getPortfolioSitemapEntries(),
      getBlogSitemapEntries(),
      getOrderSitemapEntries(),
      getLegalSitemapEntries(),
      getAuditPageLastModified(),
      getSiteSettingsLastModified(),
    ])

  const contentStamp = maxLastModified([
    auditLastMod,
    siteSettingsLastMod,
    ...services.map((r) => r.lastModified),
    ...portfolio.map((r) => r.lastModified),
    ...blog.map((r) => r.lastModified),
    ...orders.map((r) => r.lastModified),
    ...legal.map((r) => r.lastModified),
  ])

  return withLocaleVersions([
    {
      path: '/',
      lastModified: contentStamp,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      path: '/portfolio',
      lastModified: maxLastModified(portfolio.map((r) => r.lastModified)) || contentStamp,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      path: '/blog',
      lastModified: maxLastModified(blog.map((r) => r.lastModified)) || contentStamp,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      path: '/contacts',
      lastModified: siteSettingsLastMod || contentStamp,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      path: '/audit',
      lastModified: auditLastMod || contentStamp,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
    {
      path: '/about',
      lastModified: siteSettingsLastMod || contentStamp,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    ...services.map((row) => ({
      path: `/services/${row.slug}`,
      lastModified: row.lastModified || contentStamp,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...portfolio.map((row) => ({
      path: `/portfolio/${row.slug}`,
      lastModified: row.lastModified || contentStamp,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...blog.map((row) => ({
      path: `/blog/${row.slug}`,
      lastModified: row.lastModified || contentStamp,
      changeFrequency: 'weekly' as const,
      priority: 0.75,
    })),
    ...Array.from(
      { length: Math.max(0, blogPageCount(blog.length, BLOG_PAGE_SIZE) - 1) },
      (_, i) => ({
        path: blogIndexHref(i + 2),
        lastModified: maxLastModified(blog.map((r) => r.lastModified)) || contentStamp,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }),
    ),
    ...orders.map((row) => ({
      path: `/order/${row.slug}`,
      lastModified: row.lastModified || contentStamp,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    ...legal.map((row) => ({
      path: row.path,
      lastModified: row.lastModified || contentStamp,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ])
}

/**
 * Dynamic sitemap with CMS `updatedAt` as lastmod.
 * ISR hourly; rebuilt immediately when `payload-content` is revalidated.
 * Never throws 5xx — falls back to static slugs.
 * RU/HE versions appear only for sections live under LOCALE_ROUTES (baked at build).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    return await buildSitemap()
  } catch (err) {
    console.error('[sitemap] generation failed, using static fallback:', err)
    return staticSitemapFallback()
  }
}
