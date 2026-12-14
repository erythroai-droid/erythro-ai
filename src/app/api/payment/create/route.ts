import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@payloadcms/db-postgres'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getOrderPlanBySlug } from '@/lib/cmsPages'
import {
  calcPlanAmount,
  calcAddonAmount,
  addonMonthlyAmount,
  addonTermDiscount,
  isHiddenAuditOrderSlug,
  tLocale,
  parsePrice,
} from '@/lib/orderPlans'
import { normalizeAuditWebsite } from '@/lib/auditFormValidation'
import { checkLabAccess, isPaidAuditCheckoutSlug } from '@/lib/auditLabAccess'
import { createGrowPayment, isGrowConfigured, toGrowFullName, toGrowIsraeliMobile } from '@/lib/payments/grow'
import { createMakeGrowPayment, isMakeGrowConfigured } from '@/lib/payments/makeGrow'
import { signPaymentReturn } from '@/lib/payments/returnSig'
import { verifyProOfferCheckoutAccess } from '@/lib/proOfferCheckoutAccess'
import { getRequestIp, consumeContactRateLimit } from '@/lib/contactRateLimit'
import { isContactHoneypotTriggered } from '@/lib/contactHoneypot'
import { AUDIT_LP_TURNSTILE_ENABLED, isAuditLpHost } from '@/lib/auditLp'
import { sanitizeLeadAttribution } from '@/lib/leadAttribution'
import { readTurnstileToken, verifyTurnstileToken } from '@/lib/turnstile'
import { requestHost } from '@/lib/vercelHost'
import { routeHref } from '@/lib/localeRoutes'

export const runtime = 'nodejs'
export const maxDuration = 30

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

/**
 * POST /api/payment/create
 *
 * Creates a contact-submission with paymentStatus=pending
 * and returns a Grow hosted-page URL.
 * When MAKE_GROW_WEBHOOK_URL is set, the URL comes from Make.
 * Otherwise the direct Grow API is used.
 * Paid checkout does not fall through to an unpaid contact submission.
 */
export async function POST(request: NextRequest) {
  const ip = getRequestIp(request)

  // Rate limit
  const limited = consumeContactRateLimit(`payment:${ip}`)
  if (!limited.ok) {
    return NextResponse.json(
      { message: 'Too many requests. Please try again later.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(limited.retryAfterSec),
          'X-RateLimit-Limit': String(limited.limit),
          'X-RateLimit-Remaining': '0',
        },
      },
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 })
  }

  // Honeypot check
  if (isContactHoneypotTriggered(body)) {
    console.warn('[api/payment/create] honeypot drop')
    return NextResponse.json({ ok: true })
  }

  // Ads LP hosts may skip Turnstile (`AUDIT_LP_TURNSTILE_ENABLED`) — same as /api/contact.
  // Order widget on apex still requires a token with action "audit".
  const requestFromAuditLp = isAuditLpHost(requestHost(request.headers))
  const skipTurnstile = requestFromAuditLp && !AUDIT_LP_TURNSTILE_ENABLED
  if (!skipTurnstile) {
    const turnstile = await verifyTurnstileToken({
      token: readTurnstileToken(body),
      action: 'audit',
      remoteip: ip === 'unknown' ? undefined : ip,
    })
    if (!turnstile.ok) {
      return NextResponse.json({ message: turnstile.message }, { status: turnstile.status })
    }
  }

  // Extract and validate required fields
  const planSlug = String(body.planSlug || '').trim()
  const name = String(body.name || '').trim()
  const email = String(body.email || '').trim()
  const phone = String(body.phone || '').trim()
  const website = body.website ? normalizeAuditWebsite(String(body.website)) : ''
  const rawLang = String(body.auditLanguage || '').trim()
  const auditLanguage: ('en' | 'ru' | 'he') | undefined =
    rawLang === 'ru' || rawLang === 'he' || rawLang === 'en' ? rawLang : undefined
  const locale = String(body.locale || 'en').trim()
  const message = String(body.message || '').trim()
  const periodId = String(body.periodId || '').trim()
  const addonIds = Array.isArray(body.addonIds)
    ? (body.addonIds as string[]).map(String)
    : []

  if (!planSlug || !name || !email) {
    return NextResponse.json(
      { message: 'Missing required fields: planSlug, name, email' },
      { status: 400 },
    )
  }

  // Resolve plan server-side
  const plan = await getOrderPlanBySlug(planSlug)
  if (!plan) {
    return NextResponse.json({ message: 'Plan not found' }, { status: 404 })
  }

  if (
    plan.checkoutMode === 'contact' ||
    plan.planId === 'manual' ||
    plan.slug === 'audit-manual'
  ) {
    return NextResponse.json(
      { message: 'This plan uses contact form, not payment checkout' },
      { status: 400 },
    )
  }

  // Promo plans (audit-pro-ads): require the same signed email token as the page gate.
  if (isHiddenAuditOrderSlug(plan.slug)) {
    const proOfferToken = String(body.proOfferToken || '').trim()
    if (!verifyProOfferCheckoutAccess(proOfferToken)) {
      return NextResponse.json({ code: 'promo_access_denied' }, { status: 403 })
    }
  }

  // A paid audit the lab cannot run must not be sold: re-check on the server what the form
  // checked (PIT-150). An unanswered worker does not block — the paid run waits for access.
  if (website && isPaidAuditCheckoutSlug(plan.slug)) {
    const access = await checkLabAccess(website, 12_000)
    if (access.checked && access.blocked) {
      return NextResponse.json(
        { ok: false, code: 'bot_protected', protection: access.protection },
        { status: 409 },
      )
    }
    if (!access.checked) console.warn(`[payment] lab access unknown: ${access.reason}`)
  }

  // Calculate amount server-side (trust nothing from client)
  const pricing = calcPlanAmount(plan, periodId)
  let addonTotal = 0
  for (const addonId of addonIds) {
    const addon = plan.addons.find((a) => a.id === addonId)
    if (addon) {
      const monthlyPrice = addonMonthlyAmount(addon)
      const months = 1 // audit plans typically have no multi-month terms
      const discount = addonTermDiscount(addon, months)
      const { final } = calcAddonAmount(monthlyPrice, months, discount)
      addonTotal += final
    }
  }
  const totalAmount = pricing.base + addonTotal // in whole currency units (shekels)
  const totalMinor = Math.round(totalAmount * 100) // convert to agorot

  if (totalAmount <= 0) {
    return NextResponse.json({ code: 'not_payable' }, { status: 409 })
  }

  if (!toGrowFullName(name)) {
    return NextResponse.json({ code: 'name_unsupported' }, { status: 400 })
  }
  if (!toGrowIsraeliMobile(phone)) {
    return NextResponse.json({ code: 'phone_unsupported' }, { status: 400 })
  }

  const useMake = isMakeGrowConfigured()
  if (!SITE_URL.startsWith('https://') || (!useMake && !isGrowConfigured())) {
    console.error('[api/payment/create] payment gateway or public HTTPS site URL is not set')
    return NextResponse.json({ code: 'payment_unavailable' }, { status: 503 })
  }

  try {
    const payload = await getPayload({ config })

    // Pending checkout only. Clear auditStatus so reconcile / admin "new" queue
    // cannot treat unpaid Grow orders like free audits (PIT-114). Worker starts after paid.
    const planTitle = tLocale(plan.card.title, locale)
    // Grow/Make hosted page shows this as product title — never the raw slug.
    const paymentDescription = `${planTitle} · Erythro.ai`
    const created = await payload.create({
      collection: 'contact-submissions',
      data: {
        name,
        email,
        phone,
        message: message || `Order: ${planTitle} — ₪${totalAmount}`,
        locale,
        source: 'audit',
        ip,
        ...sanitizeLeadAttribution(body.attribution),
        ...(website ? { website } : {}),
        ...(auditLanguage ? { auditLanguage } : {}),
        planSlug,
        planTotal: `₪${totalAmount}`,
        paymentStatus: 'pending',
        paymentProvider: 'grow',
        paymentAmount: totalAmount,
      },
    })

    // Payload default for auditStatus is `new` — wipe so unpaid never looks queueable.
    await payload.db.drizzle.execute(sql`
      UPDATE "contact_submissions"
      SET "audit_status" = NULL,
          "updated_at" = now()
      WHERE "id" = ${created.id}
    `)

    const submissionId = String(created.id)

    const sig = signPaymentReturn(submissionId)
    // Return pages in the checkout language: `/ru/order/success` while RU routes are live,
    // otherwise the EN URL (its copy then follows the locale cookie, as before). Plan §4 «Фаза 6».
    const returnLocale = locale === 'ru' || locale === 'he' ? locale : 'en'
    const paymentInput = {
      amount: totalMinor,
      currency: 'ILS' as const,
      description: paymentDescription,
      locale: (locale === 'ru' || locale === 'he' || locale === 'en' ? locale : 'en') as
        | 'en'
        | 'ru'
        | 'he',
      customer: { name: toGrowFullName(name) || name, email, phone: toGrowIsraeliMobile(phone) || phone },
      successUrl: `${SITE_URL}${routeHref(returnLocale, '/order/success')}?id=${submissionId}&sig=${encodeURIComponent(sig)}`,
      cancelUrl: `${SITE_URL}${routeHref(returnLocale, '/order/cancel')}?slug=${encodeURIComponent(planSlug)}`,
      webhookUrl: `${SITE_URL}/api/payment/webhook`,
      metadata: {
        submissionId,
        planSlug,
      },
    }
    const result = useMake
      ? await createMakeGrowPayment(paymentInput)
      : await createGrowPayment(paymentInput)

    if (!result.ok) {
      console.error('[api/payment/create] payment error:', result.message)
      await payload.update({
        collection: 'contact-submissions',
        id: created.id,
        data: { paymentStatus: 'failed' },
      }).catch(() => {})
      return NextResponse.json({ code: 'payment_unavailable' }, { status: 503 })
    }

    const saved = await payload
      .update({
        collection: 'contact-submissions',
        id: created.id,
        data: { paymentTransactionId: result.transactionUid },
      })
      .then(() => true)
      .catch((err) => {
        console.error('[api/payment/create] failed to save process ref:', err)
        return false
      })
    if (!saved) {
      await payload
        .update({
          collection: 'contact-submissions',
          id: created.id,
          data: { paymentStatus: 'failed' },
        })
        .catch(() => {})
      return NextResponse.json({ code: 'payment_unavailable' }, { status: 503 })
    }

    return NextResponse.json({
      ok: true,
      paymentUrl: result.paymentUrl,
      submissionId,
    })
  } catch (err) {
    console.error('[api/payment/create] Server error:', err)
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
