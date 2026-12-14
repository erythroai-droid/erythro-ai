import type { ContactFormSource } from '@/lib/contactNotification'
import {
  AUDIT_REPORT_LANGUAGES,
  isAuditWebsiteFormat,
  sanitizeAuditWebsite,
  type AuditReportLanguage,
} from '@/lib/auditFormValidation'
import {
  sanitizeEmail,
  sanitizeLocale,
  sanitizeMessage,
  sanitizePhone,
  sanitizePlainText,
  sanitizeWebsiteInput,
} from '@/lib/contactSanitize'
import { sanitizeLeadAttribution, type LeadAttribution } from '@/lib/leadAttribution'
import { isFreeAuditPlanSlug } from '@/lib/orderPlans'
import { toE164Phone } from '@/lib/phoneE164'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PLAN_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/i

export const CONTACT_LIMITS = {
  name: 120,
  email: 254,
  phone: 40,
  message: 5000,
  website: 500,
  planSlug: 64,
  planTotal: 80,
} as const

export type ContactSubmissionInput = {
  name: string
  email: string
  phone: string
  message: string
  locale?: string
  source: ContactFormSource
  privacyConsent: true
  website?: string
  auditLanguage?: AuditReportLanguage
  planSlug?: string
  planTotal?: string
  auditStatus?: 'new' | 'in_progress' | 'report_sent'
  /** Leak calculator step-2 metrics (optional; stored in auditSummary). */
  calcRevenue?: number
  calcClients?: number
  /** Free audit form: «Don’t email me tips and offers» (+ the notice version shown). */
  mailOptOut?: boolean
  mailNoticeVersion?: string
  /** utm_* and referrer host of the visit (all forms). */
  attribution: LeadAttribution
}

export type ContactGuardFailure = {
  ok: false
  status: 400 | 413
  message: string
}

export type ContactGuardSuccess = {
  ok: true
  data: ContactSubmissionInput
}

export type ContactGuardResult = ContactGuardFailure | ContactGuardSuccess

function parseSource(value: unknown): ContactFormSource {
  if (value === 'order') return 'order'
  if (value === 'audit') return 'audit'
  return 'contact'
}

function parseAuditLanguage(value: unknown): AuditReportLanguage | undefined {
  if (typeof value !== 'string') return undefined
  const lang = value.trim().toLowerCase()
  return (AUDIT_REPORT_LANGUAGES as readonly string[]).includes(lang)
    ? (lang as AuditReportLanguage)
    : undefined
}

/**
 * Isolated filter layer for `/api/contact`:
 * sanitize → validate → typed payload (before Payload CMS / SMTP).
 */
export function guardContactSubmission(body: unknown): ContactGuardResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, message: 'Invalid JSON' }
  }

  const raw = body as Record<string, unknown>
  const name = sanitizePlainText(raw.name, CONTACT_LIMITS.name)
  const email = sanitizeEmail(raw.email)
  const phone = sanitizePhone(raw.phone)
  const message = sanitizeMessage(raw.message, CONTACT_LIMITS.message)
  const locale = sanitizeLocale(raw.locale)
  const source = parseSource(raw.source)
  const privacyConsent = raw.privacyConsent === true
  const planSlugRaw = sanitizePlainText(raw.planSlug, CONTACT_LIMITS.planSlug).toLowerCase()
  /** Free audit (`/audit` or `/order/audit-free`) — name/phone not collected. */
  const isFreeAudit =
    source === 'audit' && (!planSlugRaw || planSlugRaw === 'audit-free')

  if (!privacyConsent) {
    return { ok: false, status: 400, message: 'Privacy consent is required' }
  }
  if (!email || !message || (!isFreeAudit && !name)) {
    return { ok: false, status: 400, message: 'Missing required fields' }
  }
  if (!EMAIL_RE.test(email)) {
    return { ok: false, status: 400, message: 'Invalid email' }
  }
  if (typeof raw.message === 'string' && raw.message.length > CONTACT_LIMITS.message * 2) {
    // Reject obviously oversized payloads before they hit CMS/mail.
    return { ok: false, status: 413, message: 'Message too long' }
  }
  if (message.length > CONTACT_LIMITS.message) {
    return { ok: false, status: 413, message: 'Message too long' }
  }

  const data: ContactSubmissionInput = {
    name,
    email,
    phone,
    message,
    locale,
    source,
    privacyConsent: true,
    attribution: sanitizeLeadAttribution(raw.attribution),
  }

  if (source === 'audit') {
    const websiteRaw = sanitizeWebsiteInput(raw.website, CONTACT_LIMITS.website)
    const website = sanitizeAuditWebsite(websiteRaw)
    const auditLanguage = parseAuditLanguage(raw.auditLanguage)
    const planSlug = planSlugRaw
    const planTotal = sanitizePlainText(raw.planTotal, CONTACT_LIMITS.planTotal)

    if (!website || !isAuditWebsiteFormat(websiteRaw)) {
      return { ok: false, status: 400, message: 'Valid website is required for audit' }
    }
    if (!auditLanguage) {
      return { ok: false, status: 400, message: 'Audit report language is required' }
    }
    if (!isFreeAudit) {
      const e164 = toE164Phone(phone)
      if (!e164) {
        return {
          ok: false,
          status: 400,
          message: 'Valid phone with country code is required for audit',
        }
      }
      data.phone = e164
    } else {
      data.phone = toE164Phone(phone) || ''
    }
    if (planSlug && !PLAN_SLUG_RE.test(planSlug)) {
      return { ok: false, status: 400, message: 'Invalid plan' }
    }
    // Paid Grow plans must use /api/payment/create — never start the worker via /api/contact.
    if (planSlug && !isFreeAuditPlanSlug(planSlug)) {
      return {
        ok: false,
        status: 400,
        message: 'Paid audit plans must use checkout payment',
      }
    }

    data.website = website
    data.auditLanguage = auditLanguage
    data.auditStatus = 'new'
    if (planSlug) data.planSlug = planSlug
    if (planTotal) data.planTotal = planTotal

    // Optional leak-calculator business inputs (for email deep link → step 4 money mode).
    const calcRevenue = parsePositiveNumber(raw.calcRevenue)
    const calcClients = parsePositiveNumber(raw.calcClients)
    if (calcRevenue != null) data.calcRevenue = calcRevenue
    if (calcClients != null) data.calcClients = calcClients

    // Opt-out checkbox of the free audit form (consent record; series skipped when true).
    if (typeof raw.mailOptOut === 'boolean') data.mailOptOut = raw.mailOptOut
    if (typeof raw.mailNoticeVersion === 'string') {
      const v = raw.mailNoticeVersion.trim()
      if (/^[\w.-]{1,32}$/.test(v)) data.mailNoticeVersion = v
    }
  }

  return { ok: true, data }
}

function parsePositiveNumber(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(n) || n <= 0) return undefined
  return Math.round(n)
}
