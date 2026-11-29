import { getAllOrderSlugs, isNonSitemapOrderSlug } from '@/lib/orderPlans'
import { getAllPortfolioSlugs, isHiddenPortfolioSlug } from '@/lib/portfolioProjects'
import { getAllServiceSlugs } from '@/lib/servicePages'
import { SERVICE_SLUG_ALIASES, canonicalServiceSlug } from '@/lib/internalLinks'
import { getCachedLegalPage } from '@/lib/legalPages.server'
import type { LegalPageId } from '@/lib/legalPages'

export type SitemapSlugEntry = {
  slug: string
  lastModified?: Date
  /** solution-plans: CMS `enabled` switch off — dropped from the sitemap. */
  disabled?: boolean
}

function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

function toDate(value: unknown): Date | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value)
    if (!Number.isNaN(d.getTime())) return d
  }
  return undefined
}

export function maxLastModified(dates: Array<Date | undefined>): Date | undefined {
  let max = 0
  for (const d of dates) {
    if (!d) continue
    const t = d.getTime()
    if (t > max) max = t
  }
  return max > 0 ? new Date(max) : undefined
}

async function fetchCollectionSitemap(
  collection: 'services' | 'portfolio-projects' | 'solution-plans' | 'blog-posts',
): Promise<SitemapSlugEntry[]> {
  if (!hasDatabase()) return []
  const { getPayload } = await import('payload')
  const config = (await import('@payload-config')).default
  const payload = await getPayload({ config })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = await (payload as any).find({
    collection,
    limit: 500,
    depth: 0,
    overrideAccess: true,
    select:
      collection === 'solution-plans'
        ? { slug: true, updatedAt: true, enabled: true }
        : { slug: true, updatedAt: true },
  })

  const out: SitemapSlugEntry[] = []
  for (const doc of res.docs || []) {
    const slug = typeof doc?.slug === 'string' ? doc.slug.trim() : ''
    if (!slug) continue
    out.push({
      slug,
      lastModified: toDate(doc.updatedAt),
      ...(doc.enabled === false ? { disabled: true } : {}),
    })
  }
  return out
}

export async function getServiceSitemapEntries(): Promise<SitemapSlugEntry[]> {
  const staticSlugs = getAllServiceSlugs()
    .map(canonicalServiceSlug)
    .filter((slug, i, all) => all.indexOf(slug) === i)
  try {
    const rows = await fetchCollectionSitemap('services')
    if (rows.length) {
      const existing = new Set(rows.map((r) => r.slug))
      // Drop legacy aliases when the live CMS slug is already listed (e.g. management → enterprise-engineering).
      for (const [alias, canonical] of Object.entries(SERVICE_SLUG_ALIASES)) {
        if (existing.has(canonical)) existing.add(alias)
      }
      const missing = staticSlugs
        .filter((slug) => !existing.has(slug))
        .map((slug) => ({ slug }))
      return [...rows.filter((r) => !SERVICE_SLUG_ALIASES[r.slug]), ...missing]
    }
  } catch (err) {
    console.error('[sitemap] services CMS failed:', err)
  }
  return staticSlugs.map((slug) => ({ slug }))
}

export async function getPortfolioSitemapEntries(): Promise<SitemapSlugEntry[]> {
  const staticSlugs = getAllPortfolioSlugs()
  try {
    const rows = (await fetchCollectionSitemap('portfolio-projects')).filter((r) => !isHiddenPortfolioSlug(r.slug))
    // Unlike services/orders, portfolio detail pages do NOT fall back to static
    // demos when CMS has any docs — merging static slugs here creates sitemap 404s
    // (e.g. /portfolio/product-launch-landing). Only list CMS-published cases.
    if (rows.length) return rows
  } catch (err) {
    console.error('[sitemap] portfolio CMS failed:', err)
  }
  return staticSlugs.map((slug) => ({ slug }))
}

export async function getBlogSitemapEntries(): Promise<SitemapSlugEntry[]> {
  if (!hasDatabase()) return []
  try {
    const { getPayload } = await import('payload')
    const config = (await import('@payload-config')).default
    const payload = await getPayload({ config })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = await (payload as any).find({
      collection: 'blog-posts',
      limit: 500,
      depth: 0,
      overrideAccess: true,
      where: { status: { equals: 'published' } },
      select: { slug: true, updatedAt: true, publishedAt: true },
    })
    const out: SitemapSlugEntry[] = []
    for (const doc of res.docs || []) {
      const slug = typeof doc?.slug === 'string' ? doc.slug.trim() : ''
      if (!slug) continue
      out.push({
        slug,
        lastModified: toDate(doc.updatedAt) || toDate(doc.publishedAt),
      })
    }
    return out
  } catch (err) {
    console.error('[sitemap] blog CMS failed:', err)
    return []
  }
}

export async function getOrderSitemapEntries(): Promise<SitemapSlugEntry[]> {
  const staticSlugs = getAllOrderSlugs().filter((slug) => !isNonSitemapOrderSlug(slug))
  try {
    const rows = await fetchCollectionSitemap('solution-plans')
    if (rows.length) {
      // Disabled CMS rows still count as "existing" so the static fallback can't re-add them.
      const existing = new Set(rows.map((r) => r.slug))
      const publicRows = rows
        .filter((r) => !r.disabled && !isNonSitemapOrderSlug(r.slug))
        .map(({ slug, lastModified }) => ({ slug, lastModified }))
      const missing = staticSlugs
        .filter((slug) => !existing.has(slug))
        .map((slug) => ({ slug }))
      return [...publicRows, ...missing]
    }
  } catch (err) {
    console.error('[sitemap] order plans CMS failed:', err)
  }
  return staticSlugs.map((slug) => ({ slug }))
}

async function fetchGlobalLastModified(slug: string): Promise<Date | undefined> {
  if (!hasDatabase()) return undefined
  try {
    const { getPayload } = await import('payload')
    const config = (await import('@payload-config')).default
    const payload = await getPayload({ config })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = await (payload as any).findGlobal({
      slug,
      depth: 0,
      overrideAccess: true,
    })
    return toDate(res?.updatedAt)
  } catch (err) {
    console.error(`[sitemap] global ${slug} CMS failed:`, err)
    return undefined
  }
}

export async function getAuditPageLastModified(): Promise<Date | undefined> {
  return fetchGlobalLastModified('audit-page')
}

export async function getSiteSettingsLastModified(): Promise<Date | undefined> {
  return fetchGlobalLastModified('site-settings')
}

export async function getLegalSitemapEntries(): Promise<
  Array<{ path: string; lastModified?: Date }>
> {
  const ids: Array<{ id: LegalPageId; path: string }> = [
    { id: 'privacy', path: '/privacy' },
    { id: 'terms', path: '/terms' },
    { id: 'accessibility', path: '/accessibility' },
  ]
  if (!hasDatabase()) {
    return ids.map(({ path }) => ({ path }))
  }
  const rows = await Promise.all(
    ids.map(async ({ id, path }) => {
      try {
        const page = await getCachedLegalPage(id)
        return { path, lastModified: toDate(page.updatedAt) }
      } catch {
        return { path }
      }
    }),
  )
  return rows
}

