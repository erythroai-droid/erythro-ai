import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import AuditClient from './AuditClient'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import { getCachedAuditPage } from '@/lib/auditPage.server'
import { tAudit } from '@/lib/auditPage'
import { ogImageForPlan } from '@/lib/ogImages'
import { isSiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/audit`): SSR `en`, locale hydrates client-side from cookie/browser (as before).
 * RU/HE (`/ru/audit`, `/he/audit`, behind LOCALE_ROUTES): SSR in the URL language (plan §4 «Фаза 6»).
 */
export const dynamic = 'force-static'
export const revalidate = 3600

const PATH = '/audit'

type Props = { params: LocaleRouteParams }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  const page = await getCachedAuditPage()
  return localePageMetadata({
    path: PATH,
    locale,
    // SEO title is separate from the H1 (`title`); empty → H1 + brand.
    title: tAudit(page.seoTitle, locale) || `${tAudit(page.title, locale)} | Erythro.ai`,
    description: tAudit(page.metaDescription, locale),
    // Child openGraph replaces layout OG — must include images (PIT-079).
    ogImage: ogImageForPlan('audit-free'),
  })
}

export default async function AuditPage({ params }: Props) {
  const locale = await requireRouteLocale(params, PATH)
  const [content, auditPageContent] = await Promise.all([
    getCachedSiteContent(),
    getCachedAuditPage(),
  ])

  return locale === 'en' ? (
    <AuditClient
      initialLocale="en"
      content={content}
      auditPageContent={auditPageContent}
      clientHydratePrefs
    />
  ) : (
    <AuditClient
      initialLocale={locale}
      content={content}
      auditPageContent={auditPageContent}
      pathLocale={locale}
    />
  )
}
