import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { getPayload } from 'payload'
import config from '@payload-config'
import PaymentReturn from '@/components/payment/PaymentReturn'
import { paymentCopy, type PaymentViewStatus } from '@/lib/payments/returnCopy'
import { verifyPaymentReturn } from '@/lib/payments/returnSig'
import { returnPageLocale } from '@/lib/payments/returnLocale'
import { buildAuditReportPath } from '@/lib/auditReport'
import { formatSubmissionTicketId } from '@/lib/submissionTicket'
import { absoluteLocaleUrl, isSiteLocale } from '@/lib/localePath'
import type { SiteLocale } from '@/lib/sitePrefs'

export const dynamic = 'force-dynamic'

interface SuccessPageProps {
  params: LocaleRouteParams
  searchParams: Promise<{ id?: string; sig?: string }>
}

function viewStatus(value: string | null | undefined): PaymentViewStatus {
  if (value === 'paid' || value === 'pending' || value === 'failed' || value === 'refunded') return value
  return 'unknown'
}

export async function generateMetadata({
  params: routeParams,
  searchParams,
}: SuccessPageProps): Promise<Metadata> {
  const params = await searchParams
  const { locale: urlLocaleRaw } = await routeParams
  const urlLocale: SiteLocale = isSiteLocale(urlLocaleRaw) ? urlLocaleRaw : 'en'
  const initialLocale = await returnPageLocale(routeParams)
  const signed = verifyPaymentReturn(params.id, params.sig)
  const titleKey = signed ? 'pendingTitle' : 'unknownTitle'
  // Self-canonical + og:url — layout otherwise inherits the locale home (noindex + wrong URL).
  const pageUrl = absoluteLocaleUrl(urlLocale, '/order/success')
  return {
    title: `${paymentCopy(titleKey, initialLocale)} | Erythro.ai`,
    robots: { index: false, follow: false },
    alternates: { canonical: pageUrl },
    openGraph: { url: pageUrl },
  }
}

export default async function PaymentSuccessPage({ params: routeParams, searchParams }: SuccessPageProps) {
  await requireRouteLocale(routeParams, '/order')
  const params = await searchParams
  const initialLocale = await returnPageLocale(routeParams)
  const locale: SiteLocale = initialLocale
  const id = params.id?.trim() || ''
  const sig = params.sig?.trim() || ''

  let status: PaymentViewStatus = 'unknown'
  let ticketId = ''
  let reportHref = ''
  let retryHref = ''
  let amount: number | null = null

  if (verifyPaymentReturn(id, sig)) {
    try {
      const payload = await getPayload({ config })
      const doc = await payload.findByID({
        collection: 'contact-submissions',
        id: Number(id),
        depth: 0,
        overrideAccess: true,
      })
      if (doc) {
        status = viewStatus(doc.paymentStatus)
        ticketId = formatSubmissionTicketId(doc.source, doc.id) || ''
        const token =
          typeof doc.reportAccessToken === 'string' ? doc.reportAccessToken.trim() : ''
        reportHref = token ? buildAuditReportPath(doc.id, token) : ''
        retryHref = doc.planSlug ? `/order/${doc.planSlug}` : ''
        amount = typeof doc.paymentAmount === 'number' ? doc.paymentAmount : null
      }
    } catch (err) {
      console.error('[order/success]', err instanceof Error ? err.message : 'error')
      status = 'pending'
    }
  }

  return (
    <PaymentReturn
      locale={locale}
      initialStatus={status}
      submissionId={status === 'unknown' ? '' : id}
      signature={status === 'unknown' ? '' : sig}
      ticketId={ticketId}
      reportHref={reportHref}
      retryHref={retryHref}
      amount={amount}
    />
  )
}
