import { getPayload } from 'payload'
import { unstable_cache } from 'next/cache'
import config from '@payload-config'
import { SITE_CONTENT_TAG } from './revalidate'
import {
  PORTFOLIO_FILTERS,
  PORTFOLIO_PROJECTS,
  isHiddenPortfolioSlug,
  type PortfolioCategory,
  type PortfolioFilter,
  type PortfolioHighlight,
  type PortfolioProject,
  type PortfolioBodySection,
} from './portfolioProjects'
import {
  SERVICE_PAGES,
  SERVICE_ID_TO_SLUG,
  type ServicePage,
  type ServiceOffering,
  type LocaleMap,
  type LocaleListMap,
} from './servicePages'
import { getPageFaq, pageFaqFromCms } from './pageFaq'
import {
  lexicalFromParagraphs,
  lexicalFromText,
  isLexicalDoc,
  lexicalHasContent,
  lexicalToPlain,
  pickLocalizedLexical,
} from './lexical'
import { mediaDocUrl } from './publicMediaUrl'
import { getPayloadLocal } from './payloadStatic'
import {
  ORDER_PLANS,
  getAllOrderSlugs,
  getOrderPlan as getStaticOrderPlan,
  isSubscriptionFeatureLabel,
  subscriptionAddonFromFeature,
  SUBSCRIPTION_ADDON_ID,
  type OrderPlan,
  type OrderAddon,
  type OrderPeriod,
} from './orderPlans'
import { sanitizeFeature, sanitizePlanTitle, sanitizeSeoTitle } from './copyHygiene'
import { relatedServiceSlugForProject } from './internalLinks'
import { solutions, type SolutionCardItem } from '@/translations'

const LOCALES = ['en', 'ru', 'he'] as const

function emptyLocaleList(): LocaleListMap {
  return { en: [], ru: [], he: [] }
}

/** Prefer MIME; fall back to URL extension when CMS mime is missing. */
function mediaKind(mime: unknown, url?: string): 'image' | 'video' {
  if (typeof mime === 'string') {
    if (mime.startsWith('video/')) return 'video'
    if (mime.startsWith('image/')) return 'image'
  }
  if (url && /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url)) return 'video'
  if (url && /\.(png|jpe?g|gif|webp|svg|avif)(\?|$)/i.test(url)) return 'image'
  return 'image'
}

/* eslint-disable @typescript-eslint/no-explicit-any */

function mediaUrl(v: any): string | undefined {
  // Prefer public Blob URL — `/api/media/file/...` breaks <video> Range on Vercel CDN.
  return mediaDocUrl(v)
}

function hasLocalizedSeo(v: any): boolean {
  if (typeof v === 'string') return v.trim().length > 0
  if (!v || typeof v !== 'object') return false
  return LOCALES.some((l) => typeof v[l] === 'string' && v[l].trim().length > 0)
}

/** CMS-only locale map — empty admin fields stay empty (no static stubs). */
function locMapCms(v: any): LocaleMap {
  return locMap(v, { en: '', ru: '', he: '' })
}

function locMap(v: any, fallback: LocaleMap = { en: '' }): LocaleMap {
  const out: LocaleMap = { ...fallback }
  if (typeof v === 'string' && v.trim()) {
    out.en = v.trim()
    return out
  }
  if (v && typeof v === 'object') {
    for (const l of LOCALES) {
      if (typeof v[l] === 'string' && v[l].trim()) out[l] = v[l].trim()
    }
  }
  return out
}

function locList(rows: any[] | undefined, key: string, fallback: LocaleListMap): LocaleListMap {
  if (!Array.isArray(rows) || rows.length === 0) return fallback
  const out: LocaleListMap = { en: [], ru: [], he: [] }
  for (const row of rows) {
    const field = row?.[key]
    for (const l of LOCALES) {
      const raw =
        typeof field === 'string'
          ? field
          : typeof field?.[l] === 'string'
            ? field[l]
            : typeof field?.en === 'string'
              ? field.en
              : ''
      const text = typeof raw === 'string' ? raw.trim() : ''
      if (text) out[l].push(text)
    }
  }
  // Keep locale arrays aligned in length for empty slots
  const max = Math.max(out.en.length, out.ru.length, out.he.length, 0)
  for (const l of LOCALES) {
    while (out[l].length < max) out[l].push(out.en[out[l].length] || '')
  }
  return out.en.length ? out : fallback
}

/** Pick a localized field value when Payload returns locale:'all' maps or a single value. */
function pickLocalizedValue(field: unknown, locale: string): unknown {
  if (field && typeof field === 'object' && !Array.isArray(field) && !isLexicalDoc(field)) {
    const map = field as Record<string, unknown>
    return map[locale] ?? map.en
  }
  return field
}

function mapPortfolioBodySection(section: any, fbSection?: PortfolioBodySection): PortfolioBodySection {
  const paragraphs = emptyLocaleList()
  const paragraphsRich: Record<string, unknown[]> = { en: [], ru: [], he: [] }

  if (Array.isArray(section.paragraphs) && section.paragraphs.length) {
    for (const p of section.paragraphs) {
      for (const l of LOCALES) {
        const raw = pickLocalizedValue(p?.text, l)
        if (isLexicalDoc(raw)) {
          paragraphsRich[l].push(raw)
          paragraphs[l].push(lexicalToPlain(raw))
        } else if (typeof raw === 'string' && raw.trim()) {
          paragraphsRich[l].push(lexicalFromText(raw))
          paragraphs[l].push(raw.trim())
        } else {
          paragraphsRich[l].push(lexicalFromText(''))
          paragraphs[l].push('')
        }
      }
    }
  } else if (fbSection) {
    return { ...fbSection }
  }

  const heading = locMapCms(section.heading)
  const hasHeading = LOCALES.some((l) => Boolean(heading[l]?.trim()))
  const images =
    Array.isArray(section.images) && section.images.length
      ? (section.images.map((img: any) => mediaUrl(img.image)).filter(Boolean) as string[])
      : []

  const hasRich = LOCALES.some((l) =>
    paragraphsRich[l].some((doc) => isLexicalDoc(doc) && lexicalHasContent(doc)),
  )

  return {
    ...(hasHeading ? { heading } : {}),
    paragraphs,
    ...(hasRich ? { paragraphsRich } : {}),
    images,
  }
}

function mapPortfolioRichField(
  field: unknown,
  fallbackPlain: LocaleMap,
): { plain: LocaleMap; rich: Record<string, unknown> } {
  const plain: LocaleMap = { en: '', ru: '', he: '' }
  const rich: Record<string, unknown> = {}

  for (const loc of LOCALES) {
    const raw = pickLocalizedValue(field, loc)
    if (isLexicalDoc(raw)) {
      rich[loc] = raw
      plain[loc] = lexicalToPlain(raw)
    } else if (typeof raw === 'string' && raw.trim()) {
      rich[loc] = lexicalFromText(raw)
      plain[loc] = raw.trim()
    } else {
      const fb = fallbackPlain[loc] || fallbackPlain.en || ''
      rich[loc] = lexicalFromText(fb)
      plain[loc] = fb
    }
  }

  return { plain, rich }
}

export function mapPortfolioDoc(d: any): PortfolioProject {
  // Prefer slug match so CMS docs never inherit unrelated seed project fields by index.
  // Trim slug — trailing spaces from import/YAML break /portfolio/[slug] lookups (PIT-109).
  const slug = typeof d.slug === 'string' ? d.slug.trim() : ''
  const fb: PortfolioProject =
    PORTFOLIO_PROJECTS.find((p) => p.slug === slug) ||
    {
      id: String(d.id ?? ''),
      slug: slug || 'project',
      title: { en: 'Project' },
      category: 'other',
      categoryLabel: { en: 'Other' },
      description: { en: '' },
      tags: [],
      image: '/images/portfolio/case-1.png',
      date: '',
      stack: [],
      client: '',
      hero: { type: 'image', src: '/images/portfolio/case-1.png' },
      summary: { en: '' },
      body: [],
    }

  const cardUrl = mediaUrl(d.cardImage) || fb.image
  const heroUrl = mediaUrl(d.heroMedia) || mediaUrl(d.cardImage) || fb.hero.src
  const heroMobileUrl =
    mediaUrl(d.heroMediaMobile) || fb.hero.srcMobile || undefined
  const heroType = mediaKind(d.heroMedia?.mimeType, heroUrl)
  const heroTypeMobile = heroMobileUrl
    ? mediaKind(d.heroMediaMobile?.mimeType, heroMobileUrl)
    : heroType

  const body: PortfolioBodySection[] =
    Array.isArray(d.body) && d.body.length
      ? d.body.map((section: any, i: number) => mapPortfolioBodySection(section, fb.body[i]))
      : fb.body

  const stack =
    Array.isArray(d.stack) && d.stack.length
      ? d.stack.map((s: any) => s.item).filter(Boolean)
      : fb.stack
  const tags =
    Array.isArray(d.tags) && d.tags.length
      ? d.tags.map((t: any) => t.tag).filter(Boolean)
      : fb.tags

  const catDoc =
    d.category && typeof d.category === 'object' && !Array.isArray(d.category)
      ? d.category
      : null
  const categoryValue =
    (typeof catDoc?.value === 'string' && catDoc.value) ||
    (typeof d.category === 'string' && d.category) ||
    fb.category

  const categoryLabelFromDoc = locMapCms(d.categoryLabel)
  const categoryLabelFromCat = locMapCms(catDoc?.label)
  const hasDocCategoryLabel = LOCALES.some((l) => Boolean(categoryLabelFromDoc[l]?.trim()))
  const hasCatCategoryLabel = LOCALES.some((l) => Boolean(categoryLabelFromCat[l]?.trim()))
  const categoryLabel =
    hasDocCategoryLabel || hasCatCategoryLabel
      ? locMap(
          hasDocCategoryLabel ? d.categoryLabel : catDoc?.label,
          hasCatCategoryLabel ? categoryLabelFromCat : fb.categoryLabel,
        )
      : fb.categoryLabel

  const seoTitle = locMapCms(d.seo?.title)
  const seoDescription = locMapCms(d.seo?.description)
  const hasSeoTitle = LOCALES.some((l) => Boolean(seoTitle[l]?.trim()))
  const hasSeoDescription = LOCALES.some((l) => Boolean(seoDescription[l]?.trim()))

  const { plain: summaryPlain, rich: summaryRich } = mapPortfolioRichField(d.summary, fb.summary)
  const { plain: subtitlePlain, rich: subtitleRich } = mapPortfolioRichField(
    d.subtitle,
    fb.subtitle || { en: '', ru: '', he: '' },
  )
  const hasSubtitle = LOCALES.some((l) => Boolean(subtitlePlain[l]?.trim()))
  const resolvedSlug = slug || fb.slug
  const highlights: PortfolioHighlight[] | undefined = Array.isArray(d.highlights)
    ? d.highlights
        .map((row: any): PortfolioHighlight => {
          const metrics = (Array.isArray(row?.metrics) ? row.metrics : [])
            .map((m: any) => ({
              value: typeof m?.value === 'string' ? m.value.trim() : '',
              label: locMapCms(m?.label),
            }))
            .filter((m: { value: string }) => m.value)
          const metricsNote = locMapCms(row?.metricsNote)
          return {
            label: locMapCms(row?.label),
            detail: locMapCms(row?.detail),
            ...(metrics.length ? { metrics } : {}),
            ...(LOCALES.some((l) => metricsNote[l]?.trim()) ? { metricsNote } : {}),
          }
        })
        .filter((row: PortfolioHighlight) => LOCALES.some((l) => row.label[l]?.trim()))
    : fb.highlights

  const planDoc =
    d.solutionPlan && typeof d.solutionPlan === 'object' && !Array.isArray(d.solutionPlan)
      ? d.solutionPlan
      : null
  const packageLabel = planDoc ? locMapCms(planDoc.title) : undefined
  const hasPackageLabel = Boolean(
    packageLabel && LOCALES.some((l) => Boolean(packageLabel[l]?.trim())),
  )
  const planSlugRaw =
    typeof planDoc?.slug === 'string'
      ? planDoc.slug.trim()
      : typeof d.solutionPlan === 'string'
        ? ''
        : ''
  const packageHref =
    hasPackageLabel && planSlugRaw ? `/order/${planSlugRaw}` : undefined

  const relatedServiceDoc =
    d.relatedService && typeof d.relatedService === 'object' && !Array.isArray(d.relatedService)
      ? d.relatedService
      : null
  const relatedServiceId =
    relatedServiceDoc?.id != null
      ? String(relatedServiceDoc.id)
      : typeof d.relatedService === 'number' || typeof d.relatedService === 'string'
        ? String(d.relatedService)
        : ''
  // Live CMS often has empty service.slug; resolve via SERVICE_ID_TO_SLUG (same as mapServiceDoc).
  const relatedServiceSlugFromCms =
    (typeof relatedServiceDoc?.slug === 'string' ? relatedServiceDoc.slug.trim() : '') ||
    (relatedServiceId ? SERVICE_ID_TO_SLUG[relatedServiceId] || '' : '')
  // CMS relation wins; otherwise keep the static slug map (seed/dev fallback).
  const relatedServiceSlug =
    relatedServiceSlugFromCms || relatedServiceSlugForProject(resolvedSlug) || null
  const relatedServiceLabelFromCms = relatedServiceDoc
    ? locMapCms(relatedServiceDoc.title)
    : undefined
  const hasRelatedServiceLabel = Boolean(
    relatedServiceLabelFromCms &&
      LOCALES.some((l) => Boolean(relatedServiceLabelFromCms[l]?.trim())),
  )

  return {
    id: String(d.id ?? fb.id),
    slug: resolvedSlug,
    title: locMap(d.title, fb.title),
    category: categoryValue as Exclude<PortfolioCategory, 'all'>,
    categoryLabel,
    description: locMap(d.description, fb.description),
    tags,
    image: cardUrl,
    date: d.date || fb.date,
    stack,
    client: d.client || fb.client,
    ...(d.link || fb.link ? { link: d.link || fb.link } : {}),
    hero: {
      type: heroType,
      src: heroUrl,
      ...(heroMobileUrl && heroMobileUrl !== heroUrl
        ? {
            srcMobile: heroMobileUrl,
            typeMobile: heroTypeMobile,
          }
        : {}),
    },
    summary: summaryPlain,
    summaryRich,
    ...(hasSubtitle
      ? {
          subtitle: subtitlePlain,
          subtitleRich,
        }
      : {}),
    ...(highlights ? { highlights } : {}),
    ...(hasPackageLabel && packageLabel
      ? {
          packageLabel,
          ...(packageHref ? { packageHref } : {}),
        }
      : {}),
    ...(relatedServiceSlug ? { relatedServiceSlug } : {}),
    ...(hasRelatedServiceLabel && relatedServiceLabelFromCms
      ? { relatedServiceLabel: relatedServiceLabelFromCms }
      : {}),
    ...(LOCALES.some((l) => Boolean(locMapCms(d.relatedAuditHref)[l]?.trim()))
      ? { relatedAuditHref: locMapCms(d.relatedAuditHref) }
      : {}),
    ...(LOCALES.some((l) => Boolean(locMapCms(d.relatedAuditLabel)[l]?.trim()))
      ? { relatedAuditLabel: locMapCms(d.relatedAuditLabel) }
      : {}),
    ...(() => {
      const g = d.performanceScores
      if (!g || typeof g !== 'object' || !g.enabled) return {}
      const performanceScores = {
        ...(typeof g.performance === 'number' ? { performance: g.performance } : {}),
        ...(typeof g.accessibility === 'number' ? { accessibility: g.accessibility } : {}),
        ...(typeof g.bestPractices === 'number' ? { bestPractices: g.bestPractices } : {}),
        ...(typeof g.seo === 'number' ? { seo: g.seo } : {}),
        ...(typeof g.agentBrowse === 'string' && g.agentBrowse.trim()
          ? { agentBrowse: g.agentBrowse.trim() }
          : {}),
      }
      const hasAny =
        performanceScores.performance != null ||
        performanceScores.accessibility != null ||
        performanceScores.bestPractices != null ||
        performanceScores.seo != null ||
        Boolean(performanceScores.agentBrowse)
      return hasAny ? { performanceScores } : {}
    })(),
    body,
    ...(hasSeoTitle ? { seoTitle } : {}),
    ...(hasSeoDescription ? { seoDescription } : {}),
  }
}

async function fetchPortfolioProjects(): Promise<PortfolioProject[]> {
  // Collection `read` requires a user — public ISR must overrideAccess (same as cards).
  const payload = await getPayloadLocal()
  const res = await payload.find({
    collection: 'portfolio-projects',
    locale: 'all',
    depth: 1,
    limit: 100,
    // Manual `order` first (ascending), then newest-added within the same order.
    sort: ['order', '-createdAt'],
    overrideAccess: true,
  })
  if (!res.docs?.length) return PORTFOLIO_PROJECTS
  // Map per-doc so one bad Lexical/body row cannot wipe the whole CMS list
  // (that fallback hid new slugs and 404'd /portfolio/[slug] — PIT-109).
  const mapped: PortfolioProject[] = []
  for (const d of res.docs as any[]) {
    if (isHiddenPortfolioSlug(d?.slug)) continue
    try {
      mapped.push(mapPortfolioDoc(d))
    } catch (err) {
      console.error(`[cmsPages] portfolio map failed for slug=${d?.slug}:`, err)
    }
  }
  return mapped.length ? mapped : PORTFOLIO_PROJECTS
}

/** Card/grid payload — skip Lexical body/summary blobs that bloat `/portfolio` HTML. */
async function fetchPortfolioProjectCards(): Promise<PortfolioProject[]> {
  const payload = await getPayloadLocal()
  const res = await payload.find({
    collection: 'portfolio-projects',
    locale: 'all',
    depth: 1,
    limit: 100,
    // Manual `order` first (ascending), then newest-added within the same order.
    sort: ['order', '-createdAt'],
    overrideAccess: true,
    select: {
      slug: true,
      title: true,
      order: true,
      category: true,
      categoryLabel: true,
      cardImage: true,
      heroMedia: true,
      heroMediaMobile: true,
      tags: true,
      stack: true,
      client: true,
      date: true,
      description: true,
      subtitle: true,
    },
  })
  if (!res.docs?.length) {
    return PORTFOLIO_PROJECTS.map((p) => ({ ...p, body: [], summary: { en: '' } }))
  }
  return res.docs
    .filter((d: any) => !isHiddenPortfolioSlug(d?.slug))
    .map((d: any) => {
    const mapped = mapPortfolioDoc(d)
    return { ...mapped, body: [], summary: mapped.summary || { en: '' } }
  })
}

async function fetchPortfolioCategories(): Promise<PortfolioFilter[]> {
  const payload = await getPayloadLocal()
  const res = await payload.find({
    collection: 'portfolio-categories',
    locale: 'all',
    depth: 0,
    limit: 100,
    sort: 'order',
    overrideAccess: true,
    where: { showInFilters: { equals: true } },
  })
  if (!res.docs?.length) {
    return PORTFOLIO_FILTERS.filter((f) => f.id !== 'all')
  }
  return res.docs
    .map((d: any) => {
      const id = typeof d.value === 'string' ? d.value.trim() : ''
      if (!id) return null
      const label = locMap(d.label, { en: id })
      if (!LOCALES.some((l) => Boolean(label[l]?.trim()))) return null
      return { id, label } satisfies PortfolioFilter
    })
    .filter(Boolean) as PortfolioFilter[]
}

function mapServiceDoc(d: any, i: number): ServicePage {
  const fb =
    SERVICE_PAGES.find((p) => p.slug === d.slug) ||
    SERVICE_PAGES[i] ||
    SERVICE_PAGES[0]
  const heroUrl = mediaUrl(d.heroMedia) || mediaUrl(d.image) || fb.hero.src
  const mime = d.heroMedia?.mimeType || d.image?.mimeType || ''
  const heroType: 'image' | 'video' = String(mime).startsWith('video/') ? 'video' : 'image'

  const features = locList(d.features, 'feature', fb.features)

  const summaryRich: Record<string, unknown> = {}
  const descriptionRich: Record<string, unknown> = {}
  const summaryPlain: LocaleMap = { en: '', ru: '', he: '' }
  const description: LocaleListMap = { en: [], ru: [], he: [] }

  for (const loc of LOCALES) {
    const sumVal =
      d.summary && typeof d.summary === 'object' && !Array.isArray(d.summary)
        ? (d.summary as Record<string, unknown>)[loc] ?? (d.summary as Record<string, unknown>).en
        : d.summary
    if (isLexicalDoc(sumVal)) {
      summaryRich[loc] = sumVal
      summaryPlain[loc] = lexicalToPlain(sumVal)
    } else if (typeof sumVal === 'string' && sumVal.trim()) {
      summaryRich[loc] = lexicalFromText(sumVal)
      summaryPlain[loc] = sumVal
    } else {
      summaryRich[loc] = lexicalFromText(fb.summary[loc] || fb.summary.en || '')
      summaryPlain[loc] = fb.summary[loc] || fb.summary.en || ''
    }

    const descVal =
      d.description && typeof d.description === 'object' && !Array.isArray(d.description)
        ? (d.description as Record<string, unknown>)[loc] ??
          (d.description as Record<string, unknown>).en
        : d.description
    if (isLexicalDoc(descVal)) {
      descriptionRich[loc] = descVal
      const plain = lexicalToPlain(descVal)
      description[loc] = plain ? [plain] : fb.description[loc] || fb.description.en || []
    } else if (Array.isArray(descVal)) {
      const paras = descVal
        .map((row: any) => (typeof row === 'string' ? row : row?.text || ''))
        .filter(Boolean)
      description[loc] = paras.length ? paras : fb.description[loc] || fb.description.en || []
      descriptionRich[loc] = lexicalFromParagraphs(description[loc])
    } else if (typeof descVal === 'string' && descVal.trim()) {
      descriptionRich[loc] = lexicalFromText(descVal)
      description[loc] = [descVal]
    } else {
      description[loc] = fb.description[loc] || fb.description.en || []
      descriptionRich[loc] = lexicalFromParagraphs(description[loc])
    }
  }

  let offerings: ServiceOffering[] = fb.offerings
  if (Array.isArray(d.offerings) && d.offerings.length) {
    offerings = d.offerings.map((o: any, oi: number) => {
      const fo = fb.offerings[oi]
      return {
        name: locMap(o.name, fo?.name || { en: '' }),
        ...(o.description || fo?.description
          ? { description: locMap(o.description, fo?.description || { en: '' }) }
          : {}),
        price: o.price || fo?.price || '',
        ...(o.pricePrefix || fo?.pricePrefix
          ? { pricePrefix: locMap(o.pricePrefix, fo?.pricePrefix || { en: 'from' }) }
          : {}),
      }
    })
  }

  return {
    id: fb.id,
    slug: d.slug || fb.slug || SERVICE_ID_TO_SLUG[fb.id] || fb.slug,
    title: locMap(d.title, fb.title),
    hero: { type: heroType, src: heroUrl },
    summary: summaryPlain,
    summaryRich,
    description,
    descriptionRich,
    features,
    offerings,
    currency:
      d.currency === 'ILS' || d.currency === 'EUR' || d.currency === 'USD'
        ? d.currency
        : fb.currency || 'USD',
    ...(hasLocalizedSeo(d.seo?.title) ? { seoTitle: locMap(d.seo.title, { en: '' }) } : {}),
    ...(hasLocalizedSeo(d.seo?.description)
      ? { seoDescription: locMap(d.seo.description, { en: '' }) }
      : {}),
    faq: pageFaqFromCms(d.faq, getPageFaq(d.slug || fb.slug)),
  }
}

async function fetchServicePages(): Promise<ServicePage[]> {
  const payload = await getPayload({ config })
  const res = await payload.find({
    collection: 'services',
    locale: 'all',
    depth: 1,
    limit: 100,
    sort: 'order',
  })
  if (!res.docs?.length) return SERVICE_PAGES
  return res.docs.map((d: any, i: number) => mapServiceDoc(d, i))
}

function localeRichMap(
  allValue: unknown,
  per: { en?: unknown; ru?: unknown; he?: unknown },
): unknown {
  const out: Record<string, unknown> = {}
  let any = false
  for (const loc of LOCALES) {
    const candidates = [pickLocalizedLexical(allValue, loc), per[loc]]
    const raw = candidates.find((row) => lexicalHasContent(row) || (typeof row === 'string' && row.trim()))
    if (raw != null) {
      out[loc] = raw
      any = true
    }
  }
  return any ? out : allValue
}

function addonFullFrom(doc: any, addon: any, index: number): unknown {
  const list = Array.isArray(doc?.addons) ? doc.addons : []
  const id = addon?.addonId || addon?.id
  const match = id
    ? list.find((row: any) => row?.addonId === id || row?.id === id)
    : undefined
  return (match ?? list[index])?.full
}

function mergePlanLocaleRichText(
  doc: any,
  per: { en?: any; ru?: any; he?: any },
): any {
  const next = { ...doc }
  next.includes = localeRichMap(doc.includes ?? doc.includesRich, {
    en: per.en?.includes,
    ru: per.ru?.includes,
    he: per.he?.includes,
  })
  if (Array.isArray(doc.addons)) {
    next.addons = doc.addons.map((addon: any, index: number) => ({
      ...addon,
      full: localeRichMap(addon.full ?? addon.fullRich, {
        en: addonFullFrom(per.en, addon, index),
        ru: addonFullFrom(per.ru, addon, index),
        he: addonFullFrom(per.he, addon, index),
      }),
    }))
  }
  return next
}

function mapOrderFromPlanDoc(d: any, i: number): OrderPlan {
  // Trim slug — trailing spaces from CMS/import create a duplicate static plan
  // at the end of the nav list, so "Next" on /order/ai-smart-card wraps to free-start (PIT-119).
  const rawSlug = typeof d.slug === 'string' ? d.slug.trim() : ''
  const fb =
    (rawSlug ? ORDER_PLANS.find((p) => p.slug === rawSlug) : undefined) ||
    ORDER_PLANS[i] ||
    ORDER_PLANS[0]
  const resolvedSlug = rawSlug || fb.slug

  const card: SolutionCardItem = {
    id: resolvedSlug,
    price: d.price ?? fb.card.price,
    currency:
      d.currency === 'USD' || d.currency === 'EUR' || d.currency === 'ILS'
        ? d.currency
        : fb.card.currency || 'ILS',
    title: sanitizePlanTitle(
      resolvedSlug,
      locMap(d.title, fb.card.title) as SolutionCardItem['title'],
    ),
    features: [],
    ...(hasLocalizedSeo(d.pricePrefix)
      ? { pricePrefix: locMapCms(d.pricePrefix) as SolutionCardItem['pricePrefix'] }
      : {}),
    ...(d.originalPrice ? { originalPrice: d.originalPrice } : {}),
    ...(d.priceNote ? { priceNote: true } : {}),
    ...(d.featured ? { featured: true } : {}),
    ...(hasLocalizedSeo(d.disclaimer)
      ? { disclaimer: locMapCms(d.disclaimer) as SolutionCardItem['disclaimer'] }
      : {}),
  }

  if (Array.isArray(d.features) && d.features.length) {
    card.features = d.features
      .filter((f: any) => !isSubscriptionFeatureLabel(locMapCms(f.label)))
      .map((f: any) => {
        const row: SolutionCardItem['features'][number] = {
          label: locMapCms(f.label) as any,
          value: locMapCms(f.value) as any,
        }

        const hasLabel = LOCALES.some((loc) => Boolean(row.label?.[loc]?.trim()))
        const hasValue = LOCALES.some((loc) => Boolean(row.value?.[loc]?.trim()))
        if (!hasLabel && !hasValue) {
          const legacy: LocaleMap = { en: '', ru: '', he: '' }
          for (const loc of LOCALES) {
            const raw =
              f.full && typeof f.full === 'object' && !Array.isArray(f.full) && !isLexicalDoc(f.full)
                ? (f.full as Record<string, unknown>)[loc] ?? (f.full as Record<string, unknown>).en
                : f.full
            if (isLexicalDoc(raw)) legacy[loc] = lexicalToPlain(raw)
            else if (typeof raw === 'string' && raw.trim()) legacy[loc] = raw.trim()
          }
          if (LOCALES.some((loc) => Boolean(legacy[loc]))) {
            row.value = legacy as any
          }
        }
        return sanitizeFeature(row)
      })
  }

  let periods: OrderPeriod[] = []
  if (Array.isArray(d.periods) && d.periods.length) {
    periods = d.periods.map((p: any) => ({
      id: p.periodId || 'full',
      label: locMapCms(p.label),
      months: typeof p.months === 'number' ? p.months : 1,
      discountPercent: typeof p.discountPercent === 'number' ? p.discountPercent : 0,
    }))
  }

  let addons: OrderAddon[] = []
  if (Array.isArray(d.addons) && d.addons.length) {
    addons = d.addons.map((a: any) => {
      const addon: OrderAddon = {
        id: a.addonId || String(a.id),
        name: locMapCms(a.name),
        description: locMapCms(a.description),
        price: (() => {
          const raw = a.priceDisplay ?? a.price
          if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            return locMapCms(raw)
          }
          if (typeof raw === 'number') {
            const s = `${raw}₪/мес`
            return { en: s, ru: s, he: s }
          }
          const s = String(raw ?? '').trim()
          return { en: s, ru: s, he: s }
        })(),
        discountMonths1:
          typeof a.discountMonths1 === 'number' ? a.discountMonths1 : Number(a.discountMonths1) || 0,
        discountMonths6:
          typeof a.discountMonths6 === 'number' ? a.discountMonths6 : Number(a.discountMonths6) || 0,
        discountMonths12:
          typeof a.discountMonths12 === 'number'
            ? a.discountMonths12
            : Number(a.discountMonths12) || 0,
        ...(a.recommended ? { recommended: true } : {}),
        ...(a.mandatory ? { mandatory: true } : {}),
        ...(hasLocalizedSeo(a.note) ? { note: locMapCms(a.note) } : {}),
      }

      const fullPlain: LocaleMap = { en: '', ru: '', he: '' }
      const fullRich: Record<string, unknown> = {}
      let hasFull = false
      const fullSource = a.full ?? a.fullRich
      for (const loc of LOCALES) {
        const raw = pickLocalizedLexical(fullSource, loc)
        if (isLexicalDoc(raw) && lexicalHasContent(raw)) {
          fullRich[loc] = raw
          fullPlain[loc] = lexicalToPlain(raw)
          hasFull = true
        } else if (typeof raw === 'string' && raw.trim()) {
          fullRich[loc] = lexicalFromText(raw)
          fullPlain[loc] = raw.trim()
          hasFull = true
        }
      }
      if (hasFull) {
        addon.full = fullPlain
        addon.fullRich = fullRich
      } else {
        const fbAddon = fb.addons.find(
          (row) =>
            row.id === addon.id ||
            (isSubscriptionFeatureLabel(row.name) && isSubscriptionFeatureLabel(addon.name)),
        )
        if (fbAddon?.full) addon.full = fbAddon.full
        if (fbAddon?.fullRich) addon.fullRich = fbAddon.fullRich
      }
      return addon
    })
  }

  // “Подписка” feature → Monthly subscription add-on when CMS has no addon yet
  const hasSubscriptionAddon = addons.some(
    (a) =>
      a.id === SUBSCRIPTION_ADDON_ID ||
      isSubscriptionFeatureLabel(a.name),
  )
  if (!hasSubscriptionAddon && Array.isArray(d.features)) {
    const homeSub = d.features.find((f: any) =>
      isSubscriptionFeatureLabel(locMapCms(f.label)),
    )
    if (homeSub) {
      const featureRow: SolutionCardItem['features'][number] = {
        label: locMapCms(homeSub.label) as any,
        value: locMapCms(homeSub.value) as any,
      }
      addons = [subscriptionAddonFromFeature(featureRow), ...addons]
    }
  }

  const slug = resolvedSlug
  const kind: OrderPlan['kind'] =
    d.kind === 'audit' || d.kind === 'solution'
      ? d.kind
      : String(slug).startsWith('audit-')
        ? 'audit'
        : fb.kind || 'solution'

  const planIdRaw =
    typeof d.planId === 'string' && d.planId.trim()
      ? d.planId.trim()
      : fb.planId ||
        (String(slug).startsWith('audit-') ? String(slug).slice('audit-'.length) : undefined)

  const checkoutMode: OrderPlan['checkoutMode'] =
    d.checkoutMode === 'contact' || d.checkoutMode === 'order'
      ? d.checkoutMode
      : fb.checkoutMode ||
        (planIdRaw === 'manual' || slug === 'audit-manual' ? 'contact' : kind === 'audit' ? 'order' : undefined)

  return {
    slug,
    kind,
    ...(d.enabled === false ? { enabled: false } : {}),
    ...(planIdRaw ? { planId: planIdRaw } : {}),
    ...(checkoutMode ? { checkoutMode } : {}),
    ...(hasLocalizedSeo(d.ctaLabel)
      ? { ctaLabel: locMapCms(d.ctaLabel) }
      : fb.ctaLabel
        ? { ctaLabel: fb.ctaLabel }
        : {}),
    ...(typeof d.ctaHref === 'string' && d.ctaHref.trim()
      ? { ctaHref: d.ctaHref.trim() }
      : fb.ctaHref
        ? { ctaHref: fb.ctaHref }
        : {}),
    ...(hasLocalizedSeo(d.cardName)
      ? { cardName: locMapCms(d.cardName) }
      : fb.cardName
        ? { cardName: fb.cardName }
        : {}),
    ...(hasLocalizedSeo(d.cardPriceNote)
      ? { cardPriceNote: locMapCms(d.cardPriceNote) }
      : fb.cardPriceNote
        ? { cardPriceNote: fb.cardPriceNote }
        : {}),
    card,
    subtitle: locMapCms(d.subtitle),
    periods,
    defaultPeriodId: periods[0]?.id || '',
    addons,
    ...(hasLocalizedSeo(d.promo) ? { promo: locMapCms(d.promo) } : {}),
    ...(hasLocalizedSeo(d.paymentNote) ? { paymentNote: locMapCms(d.paymentNote) } : {}),
    ...(() => {
      const includesPlain: LocaleMap = { en: '', ru: '', he: '' }
      const includesRich: Record<string, unknown> = {}
      let hasIncludes = false
      const includesSource = d.includes ?? d.includesRich
      for (const loc of LOCALES) {
        const raw = pickLocalizedLexical(includesSource, loc)
        if (isLexicalDoc(raw) && lexicalHasContent(raw)) {
          includesRich[loc] = raw
          includesPlain[loc] = lexicalToPlain(raw)
          hasIncludes = true
        } else if (typeof raw === 'string' && raw.trim()) {
          includesRich[loc] = lexicalFromText(raw)
          includesPlain[loc] = raw.trim()
          hasIncludes = true
        }
      }
      if (!hasIncludes && (fb.includes || fb.includesRich)) {
        return {
          ...(fb.includes ? { includes: fb.includes } : {}),
          ...(fb.includesRich ? { includesRich: fb.includesRich } : {}),
        }
      }
      return hasIncludes ? { includes: includesPlain, includesRich } : {}
    })(),
    ...(hasLocalizedSeo(d.taxNote) ? { taxNote: locMapCms(d.taxNote) } : {}),
    ...(hasLocalizedSeo(d.taxValue) ? { taxValue: locMapCms(d.taxValue) } : {}),
    ...(() => {
      const cmsSeo = hasLocalizedSeo(d.seo?.title) ? locMapCms(d.seo.title) : undefined
      const seoTitle = sanitizeSeoTitle(slug, cmsSeo || fb.seoTitle, card.title)
      return seoTitle ? { seoTitle } : {}
    })(),
    ...(hasLocalizedSeo(d.seo?.description) ? { seoDescription: locMapCms(d.seo.description) } : {}),
  }
}

async function fetchOrderPlans(): Promise<OrderPlan[]> {
  const payload = await getPayload({ config })
  // Single locale:'all' find — previously 4 parallel finds (all+en+ru+he) dominated
  // Shared Pooler egress. mergePlanLocaleRichText still normalizes Lexical from all-maps.
  const res = await payload.find({
    collection: 'solution-plans',
    depth: 0,
    limit: 100,
    sort: 'order',
    locale: 'all',
    overrideAccess: true,
  })
  if (!res.docs?.length) return ORDER_PLANS
  const emptyPer = {}
  const cmsPlans = res.docs.flatMap((d: any, i: number) => {
    try {
      const merged = mergePlanLocaleRichText(d, emptyPer)
      return [mapOrderFromPlanDoc(merged, i)]
    } catch (err) {
      console.error('[cmsPages] skip plan', d?.slug ?? d?.id, err)
      return []
    }
  })
  if (!cmsPlans.length) return ORDER_PLANS
  const cmsSlugs = new Set(cmsPlans.map((p) => p.slug))
  const extraStatic = ORDER_PLANS.filter((p) => !cmsSlugs.has(p.slug))
  return [...cmsPlans, ...extraStatic]
}

/**
 * Cached CMS read whose static fallback is never cached (PIT-189, same rule as PIT-186):
 * the `fetch*` loaders throw on Payload / DB failure, so `unstable_cache` stores only real CMS
 * results; on an error the static seed is served for the current request only and the next
 * request reads the CMS again. (An empty CMS collection still returns the seed — that is a real
 * result and is cached as before.)
 */
function cachedCmsRead<T>(
  load: () => Promise<T>,
  key: string,
  fallback: () => T,
  label: string,
): () => Promise<T> {
  const cached = unstable_cache(load, [key], { tags: [SITE_CONTENT_TAG], revalidate: false })
  return async () => {
    try {
      return await cached()
    } catch (err) {
      console.error(`[cmsPages] ${label} fallback (not cached):`, err)
      return fallback()
    }
  }
}

// v4: keep all locales for client-side language switching (like services)
// v10: trim slugs + per-doc map (trailing-space slugs 404'd detail pages)
// v26: rosso-garage four languages (EN/RU/HE/AR)
// v37: DB errors no longer cache the static seed (PIT-189)
export const getCachedPortfolioProjects = cachedCmsRead(
  () => fetchPortfolioProjects(),
  'portfolio-projects-v37-no-fallback-cache',
  () => PORTFOLIO_PROJECTS,
  'portfolio',
)

/** Lean list for `/portfolio` index — avoids shipping every project body Lexical tree. */
export const getCachedPortfolioProjectCards = cachedCmsRead(
  () => fetchPortfolioProjectCards(),
  'portfolio-project-cards-v10-no-fallback-cache',
  () => PORTFOLIO_PROJECTS.map((p) => ({ ...p, body: [], summary: { en: '' } })),
  'portfolio cards',
)

export const getCachedPortfolioCategories = cachedCmsRead(
  () => fetchPortfolioCategories(),
  'portfolio-categories-v3-no-fallback-cache',
  () => PORTFOLIO_FILTERS.filter((f) => f.id !== 'all'),
  'portfolio categories',
)

export async function getPortfolioProjectBySlug(
  slug: string,
): Promise<PortfolioProject | undefined> {
  const all = await getCachedPortfolioProjects()
  return all.find((p) => p.slug === slug)
}

export async function getAllPortfolioSlugsCms(): Promise<string[]> {
  const all = await getCachedPortfolioProjects()
  return all.map((p) => p.slug)
}

export const getCachedServicePages = cachedCmsRead(
  () => fetchServicePages(),
  'service-pages-v5-no-fallback-cache',
  () => SERVICE_PAGES,
  'services',
)

export async function getServicePageBySlug(slug: string): Promise<ServicePage | undefined> {
  const { canonicalServiceSlug } = await import('@/lib/internalLinks')
  const resolved = canonicalServiceSlug(slug)
  const all = await getCachedServicePages()
  return (
    all.find((p) => p.slug === resolved) ||
    all.find((p) => p.slug === slug) ||
    SERVICE_PAGES.find((p) => p.slug === resolved) ||
    SERVICE_PAGES.find((p) => p.slug === slug)
  )
}

export async function getAllServiceSlugsCms(): Promise<string[]> {
  const all = await getCachedServicePages()
  const slugs = all.map((p) => p.slug).filter(Boolean)
  return slugs.length ? slugs : SERVICE_PAGES.map((p) => p.slug)
}

/**
 * Every plan incl. CMS-disabled ones (`enabled: false`). Disabled rows stay in the list so the
 * static ORDER_PLANS fallback never brings a switched-off package back. Public callers use
 * `getCachedOrderPlans` (enabled only).
 * On a DB error the static list is served for that request only — never cached (PIT-189), so a
 * CMS-disabled package cannot stay resurrected until the next CMS save.
 */
const getCachedAllOrderPlans = cachedCmsRead(
  () => fetchOrderPlans(),
  'order-plans-v12-no-fallback-cache',
  () => ORDER_PLANS,
  'order plans',
)

export const isOrderPlanEnabled = (p: Pick<OrderPlan, 'enabled'>) => p.enabled !== false

/** Plans shown on the site (CMS `enabled` switch on). */
export const getCachedOrderPlans = async (): Promise<OrderPlan[]> =>
  (await getCachedAllOrderPlans()).filter(isOrderPlanEnabled)

export async function getOrderPlanBySlug(slug: string): Promise<OrderPlan | undefined> {
  const needle = (slug || '').trim()
  if (!needle) return undefined
  const all = await getCachedAllOrderPlans()
  const hit = all.find((p) => p.slug === needle)
  if (hit) return isOrderPlanEnabled(hit) ? hit : undefined
  return getStaticOrderPlan(needle)
}

export async function getAllOrderSlugsCms(): Promise<string[]> {
  const all = await getCachedAllOrderPlans()
  // Contact-mode plans (Manual) have no public /order page — keep slug for admin/KB only.
  // Disabled plans have no page either.
  const slugs = all
    .filter((p) => isOrderPlanEnabled(p) && p.checkoutMode !== 'contact')
    .map((p) => p.slug)
    .filter(Boolean)
  if (slugs.length || all.length) return slugs
  return getAllOrderSlugs().filter((slug) => {
    const p = getStaticOrderPlan(slug)
    return p?.checkoutMode !== 'contact'
  })
}

/** AI Audit Pricing cards for `/audit` — solution-plans kind=audit (static fallback). */
export async function getAuditPricingPlans() {
  const { mergeAuditPricingPlans, staticAuditPricingPlans } = await import('./auditPricingPlans')
  try {
    // All plans incl. disabled — merge drops them and skips their static fallback.
    const plans = await getCachedAllOrderPlans()
    const audit = plans.filter(
      (p) => p.kind === 'audit' || (p.slug || '').startsWith('audit-'),
    )
    return mergeAuditPricingPlans(audit)
  } catch (err) {
    console.error('[cmsPages] audit pricing plans fallback:', err)
    return staticAuditPricingPlans()
  }
}
