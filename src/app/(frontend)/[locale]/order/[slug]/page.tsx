import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound, permanentRedirect } from 'next/navigation'
import OrderClient from './OrderClient'
import { getCachedSeoSettings, getCachedSiteContent } from '@/lib/getSiteContent'
import { getAllOrderSlugsCms, getCachedOrderPlans, getOrderPlanBySlug } from '@/lib/cmsPages'
import {
  getAllOrderSlugs,
  isHiddenAuditOrderSlug,
  ORDER_PLANS,
  tLocale,
} from '@/lib/orderPlans'
import { orderPageTitleSuffix } from '@/lib/copyHygiene'
import { getCachedAuditPage } from '@/lib/auditPage.server'
import { ogImageFields, ogImageForPlan } from '@/lib/ogImages'
import { verifyProOfferCheckoutAccess } from '@/lib/proOfferCheckoutAccess'
import { getRequestPrefs } from '@/lib/requestPrefs'
import { isSiteLocale } from '@/lib/sitePrefs'
import { absoluteLocaleUrl, localePath, type SiteLocale } from '@/lib/localePath'
import { routeHref } from '@/lib/localeRoutes'
import { localePageMetadata } from '@/lib/localePageMetadata'

const SUPPORTED_LOCALES = ['en', 'ru', 'he']
const DEFAULT_LOCALE = 'en'
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

interface OrderPageProps {
  params: Promise<{ locale: string; slug: string }>
  searchParams: Promise<{ lang?: string; t?: string }>
}

/**
 * Locale of the page copy.
 * `/ru/order/…`, `/he/order/…` (LOCALE_ROUTES, plan §4 «Фаза 6») — always the URL language.
 * `/order/…` (EN URL) — as before: `?lang=` from ads LP (cross-subdomain), then the locale cookie.
 */
function orderCopyLocale(
  urlLocale: string,
  langParam: string | undefined,
  cookieLocale: string | undefined,
): SiteLocale {
  if (urlLocale === 'ru' || urlLocale === 'he') return urlLocale
  if (isSiteLocale(langParam)) return langParam
  if (cookieLocale && SUPPORTED_LOCALES.includes(cookieLocale)) return cookieLocale as SiteLocale
  return DEFAULT_LOCALE
}

export async function generateStaticParams() {
  const allow = (slug: string) => {
    if (isHiddenAuditOrderSlug(slug)) return false
    const p = ORDER_PLANS.find((row) => row.slug === slug)
    return p?.checkoutMode !== 'contact'
  }
  try {
    const slugs = await getAllOrderSlugsCms()
    if (slugs.length) return slugs.filter(allow).map((slug) => ({ slug }))
  } catch {
    /* fall through */
  }
  return getAllOrderSlugs()
    .filter(allow)
    .map((slug) => ({ slug }))
}

export async function generateMetadata({ params, searchParams }: OrderPageProps): Promise<Metadata> {
  const { locale: urlLocaleRaw, slug } = await params
  const { lang: langParam, t: accessToken } = await searchParams
  if (!isSiteLocale(urlLocaleRaw)) return {}
  const urlLocale: SiteLocale = urlLocaleRaw
  const plan = await getOrderPlanBySlug(slug)

  if (!plan) {
    return { title: 'Order not found | Erythro.ai' }
  }

  if (isHiddenAuditOrderSlug(plan.slug) && !verifyProOfferCheckoutAccess(accessToken)) {
    return { title: 'Order not found | Erythro.ai', robots: { index: false, follow: false } }
  }

  const cookieStore = await cookies()
  const locale = orderCopyLocale(urlLocale, langParam, cookieStore.get('NEXT_LOCALE')?.value)

  const customTitle = tLocale(plan.seoTitle, locale)
  const customDescription = tLocale(plan.seoDescription, locale)
  const pageTitle = tLocale(plan.card.title, locale)
  const orderSuffix = orderPageTitleSuffix(locale)
  const title = customTitle || `${pageTitle} | ${orderSuffix} | Erythro.ai`
  const subtitle = customDescription || tLocale(plan.subtitle, locale)
  const seo = await getCachedSeoSettings()
  const ogImage = ogImageForPlan(plan.slug, seo.ogImage)
  const path = `/order/${plan.slug}`

  // Public plan: canonical on this URL version; hreflang / og:locale while RU/HE versions are
  // live (flag off → the same output as before Phase 6). `locale` here is the URL language —
  // on the EN URL the copy may still follow `?lang=` / cookie, as before.
  if (!isHiddenAuditOrderSlug(plan.slug)) {
    return localePageMetadata({
      path,
      locale: urlLocale,
      title,
      description: subtitle,
      ogImage,
    })
  }

  const ogImages = [ogImageFields(ogImage, title)]
  return {
    title,
    description: subtitle,
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    openGraph: {
      title,
      description: subtitle,
      url: absoluteLocaleUrl(urlLocale, path, SITE_URL),
      siteName: 'Erythro.ai',
      type: 'website',
      images: ogImages,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: subtitle,
      images: [ogImage],
    },
  }
}

export default async function OrderPage({ params, searchParams }: OrderPageProps) {
  const urlLocale = await requireRouteLocale(params, '/order')
  const pathLocale = urlLocale === 'en' ? undefined : urlLocale
  const { slug } = await params
  const { lang: langParam, t: accessToken } = await searchParams
  const plan = await getOrderPlanBySlug(slug)
  if (!plan) notFound()

  // Manual / contact-mode plans have no Grow checkout — CTA is #contact-modal on /audit.
  if (
    plan.checkoutMode === 'contact' ||
    plan.planId === 'manual' ||
    plan.slug === 'audit-manual'
  ) {
    permanentRedirect(routeHref(urlLocale, '/audit'))
  }

  // Redirect legacy aliases (e.g. /order/ai-business-card → /order/ai-smart-card) with 308,
  // staying in the URL language (`/ru/order/…` → `/ru/order/…`).
  if (slug !== plan.slug && !isHiddenAuditOrderSlug(plan.slug)) {
    const qs = new URLSearchParams()
    if (langParam) qs.set('lang', langParam)
    if (accessToken) qs.set('t', accessToken)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    permanentRedirect(`${localePath(urlLocale, `/order/${plan.slug}`)}${suffix}`)
  }

  // Meta ads Pro promo: only from signed email link (?t=).
  let proOfferToken: string | undefined
  if (isHiddenAuditOrderSlug(plan.slug)) {
    const claims = verifyProOfferCheckoutAccess(accessToken)
    if (!claims || !accessToken?.trim()) notFound()
    proOfferToken = accessToken.trim()
  }

  const prefs = await getRequestPrefs('light')
  // `/ru|he/order/…` → URL language. EN URL: prefer ?lang= from ads LP (cross-subdomain;
  // cookie on audit-* does not apply here), then the cookie.
  const initialLocale = pathLocale ?? (isSiteLocale(langParam) ? langParam : prefs.initialLocale)
  const initialTheme = prefs.initialTheme
  const [content, plans, auditPageContent] = await Promise.all([
    getCachedSiteContent(),
    getCachedOrderPlans().catch(() => ORDER_PLANS),
    getCachedAuditPage(),
  ])

  const list = plans.length ? plans : ORDER_PLANS
  const isAuditPlan = plan.kind === 'audit' || plan.slug.startsWith('audit-')
  // Promo-only slugs (e.g. audit-pro-ads) stay off plan hopping and public nav cycles.
  const hideNeighbors = isHiddenAuditOrderSlug(plan.slug)
  const navList = list.filter((p) => {
    if (p.checkoutMode === 'contact') return false
    if (isHiddenAuditOrderSlug(p.slug)) return false
    return isAuditPlan
      ? p.kind === 'audit' || p.slug.startsWith('audit-')
      : !p.kind || p.kind === 'solution' || !p.slug.startsWith('audit-')
  })
  const effectiveList = navList.length ? navList : list
  const index = effectiveList.findIndex((p) => p.slug === plan.slug)
  const prevPlan =
    hideNeighbors || index < 0
      ? null
      : index > 0
        ? effectiveList[index - 1]
        : effectiveList.length > 1
          ? effectiveList[effectiveList.length - 1]
          : null
  const nextPlan =
    hideNeighbors || index < 0
      ? null
      : index >= 0 && index < effectiveList.length - 1
        ? effectiveList[index + 1]
        : effectiveList.length > 1
          ? effectiveList[0]
          : null

  const toNeighbor = (p: (typeof list)[number] | null) =>
    p
      ? {
          slug: p.slug,
          title: tLocale(p.card.title, initialLocale),
        }
      : null

  return (
    <OrderClient
      initialLocale={initialLocale}
      initialTheme={initialTheme}
      pathLocale={pathLocale}
      content={content}
      plan={plan}
      prev={toNeighbor(prevPlan)}
      next={toNeighbor(nextPlan)}
      auditForm={isAuditPlan ? auditPageContent.form : undefined}
      proOfferToken={proOfferToken}
    />
  )
}
