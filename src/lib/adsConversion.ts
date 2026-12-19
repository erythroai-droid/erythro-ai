import { ANALYTICS_GA_ID, requestAnalyticsScripts } from '@/lib/analyticsEager'
import { CONSENT_DECLINED, CONSENT_EVENT, getConsentValue, hasAcceptedConsent } from '@/lib/privacyConsent'
import type { AuditLeadChannel } from '@/lib/auditLp'
import type { LeadAttribution } from '@/lib/leadAttribution'
import { metaLeadContentName } from '@/lib/metaLead'
import { readPageLanguageConfigParams } from '@/lib/analyticsPageLanguage'
import { trackLinkedInConversion } from '@/lib/linkedinInsight'

const GA_ID = ANALYTICS_GA_ID
const PURCHASE_SEND_TO = 'AW-18453652197/-mcPCMys6Z0dEOXFsd9E'
const LEAD_SEND_TO = 'AW-18453652197/L4VgCMWPhZ4dEOXFsd9E'
const SENT_KEY_PREFIX = 'erythro:ads-purchase:'
const LEAD_KEY_PREFIX = 'erythro:ads-lead:'
const GA_PURCHASE_KEY_PREFIX = 'erythro:ga-purchase:'
const GA_LEAD_KEY_PREFIX = 'erythro:ga-lead:'
const META_LEAD_KEY_PREFIX = 'erythro:meta-lead:'
const LINKEDIN_LEAD_KEY_PREFIX = 'erythro:li-lead:'

declare global {
  interface Window {
    __ERYTHRO_GA_CONFIGURED__?: boolean
    __ERYTHRO_META_PAGEVIEW_SENT__?: boolean
    __ERYTHRO_INITIAL_UTM__?: Record<string, string | undefined>
    fbq?: (
      command: string,
      eventOrAction?: string,
      params?: Record<string, unknown>,
      options?: { eventID?: string },
    ) => void
  }
}

/**
 * Extracts explicit UTM parameters from the current URL or the initial landing snapshot
 * (`window.__ERYTHRO_INITIAL_UTM__`), with automatic attribution fallback for `fbclid`
 * (`fb / paid`) and `gclid` / `gbraid` / `wbraid` (`google / cpc`).
 */
export function readCampaignConfigParams(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  const out: Record<string, string> = {}
  try {
    const sp = new URLSearchParams(window.location.search || '')
    const initial = window.__ERYTHRO_INITIAL_UTM__ || {}
    const fbclid = sp.get('fbclid')
    const gclid = sp.get('gclid') || sp.get('gbraid') || sp.get('wbraid')
    const name = sp.get('utm_campaign') || initial.campaign_name
    const source =
      sp.get('utm_source') ||
      initial.campaign_source ||
      (fbclid ? 'fb' : gclid ? 'google' : undefined)
    const medium =
      sp.get('utm_medium') ||
      initial.campaign_medium ||
      (fbclid ? 'paid' : gclid ? 'cpc' : undefined)
    const content = sp.get('utm_content') || initial.campaign_content
    const term = sp.get('utm_term') || initial.campaign_term

    if (name) out.campaign_name = name
    if (source) out.campaign_source = source
    if (medium) out.campaign_medium = medium
    if (content) out.campaign_content = content
    if (term) out.campaign_term = term
  } catch {
    // ignore URLSearchParams errors
  }
  return out
}

/**
 * Where the visitor came from, sent with every lead form and saved on the submission: `utm_*` of the link
 * and the referring host. Reads the URL and `document.referrer` only — no cookies or device storage,
 * so it does not depend on the cookie banner. Server side: `sanitizeLeadAttribution`.
 */
export function readLeadAttribution(): LeadAttribution {
  if (typeof window === 'undefined') return {}
  const c = readCampaignConfigParams()
  let referrer: string | undefined
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : ''
    if (host && host !== window.location.hostname) referrer = host
  } catch {
    // Malformed referrer
  }
  return {
    utmSource: c.campaign_source,
    utmMedium: c.campaign_medium,
    utmCampaign: c.campaign_name,
    utmContent: c.campaign_content,
    utmTerm: c.campaign_term,
    utmId: new URLSearchParams(window.location.search).get('utm_id') || undefined,
    referrer,
  }
}

/**
 * Synchronously applies an already given Accept to Google / Meta and initializes GA4 config, so a conversion
 * fired right after is not lost. Also starts the gtag.js / Meta load if it has not started yet.
 *
 * Returns false unless the visitor pressed Accept in the cookie banner. A form submit or a payment is not
 * consent to ad tags and never changes the banner choice (PIT-196).
 */
export function ensureAnalyticsConsentAndGaConfig(): boolean {
  if (typeof window === 'undefined') return false
  if (!hasAcceptedConsent()) return false

  // Inject network tags before consent update / events (dataLayer queues).
  requestAnalyticsScripts()

  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
      analytics_storage: 'granted',
      functionality_storage: 'granted',
      security_storage: 'granted',
    })

    if (!window.__ERYTHRO_GA_CONFIGURED__) {
      window.__ERYTHRO_GA_CONFIGURED__ = true
      window.gtag('config', GA_ID, {
        anonymize_ip: true,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        send_page_view: true,
        ...readPageLanguageConfigParams(),
        ...readCampaignConfigParams(),
      })
    }
  }

  if (typeof window.fbq === 'function') {
    try {
      window.fbq('consent', 'grant')
      if (!window.__ERYTHRO_META_PAGEVIEW_SENT__) {
        window.__ERYTHRO_META_PAGEVIEW_SENT__ = true
        window.fbq('track', 'PageView')
      }
    } catch {
      // ignore fbq errors
    }
  }
  return true
}

/**
 * Sends conversions now after Accept, never after Decline. With no choice yet it waits for the banner on this
 * page: Accept later sends them, Decline or leaving the page drops them.
 */
function withAnalyticsConsent(send: () => void) {
  if (typeof window === 'undefined') return
  if (ensureAnalyticsConsentAndGaConfig()) {
    send()
    return
  }
  if (getConsentValue() === CONSENT_DECLINED) return
  window.addEventListener(
    CONSENT_EVENT,
    () => {
      if (ensureAnalyticsConsentAndGaConfig()) send()
    },
    { once: true },
  )
}

/** GA4 Key Events «purchase» + «close_convert_lead». Fires once per transactionId. */
export function trackGaPurchase(transactionId: string, value: number | null) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function' || !transactionId) return

  const key = `${GA_PURCHASE_KEY_PREFIX}${transactionId}`
  try {
    if (window.localStorage.getItem(key)) return
    window.localStorage.setItem(key, '1')
  } catch {
    // Storage blocked
  }

  const numericValue = typeof value === 'number' && value > 0 ? value : 1

  window.gtag('event', 'purchase', {
    send_to: GA_ID,
    transaction_id: transactionId,
    value: numericValue,
    currency: 'ILS',
  })

  window.gtag('event', 'close_convert_lead', {
    send_to: GA_ID,
    transaction_id: transactionId,
    value: numericValue,
    currency: 'ILS',
  })
}

/** GA4 Key Event «qualify_lead» (and optional «close_convert_lead» for package orders). */
export function trackGaLead(
  transactionId: string,
  options?: { leadSource?: string; planSlug?: string; closeConvert?: boolean },
) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function' || !transactionId) return

  const key = `${GA_LEAD_KEY_PREFIX}${transactionId}`
  try {
    if (window.localStorage.getItem(key)) return
    window.localStorage.setItem(key, '1')
  } catch {
    // Storage blocked
  }

  const eventParams: Record<string, unknown> = {
    send_to: GA_ID,
    transaction_id: transactionId,
    value: 1,
    currency: 'ILS',
    ...(options?.leadSource ? { lead_source: options.leadSource } : {}),
    ...(options?.planSlug ? { plan_slug: options.planSlug } : {}),
    ...readCampaignConfigParams(),
  }

  window.gtag('event', 'qualify_lead', eventParams)

  if (options?.closeConvert) {
    window.gtag('event', 'close_convert_lead', eventParams)
  }
}

/** Google Ads «Покупка» + GA4 «purchase» / «close_convert_lead». Fires once per submission per browser. */
export function trackAdsPurchase(transactionId: string, value: number | null) {
  if (typeof window === 'undefined' || !transactionId) return
  withAnalyticsConsent(() => sendAdsPurchase(transactionId, value))
}

function sendAdsPurchase(transactionId: string, value: number | null) {
  if (typeof window.gtag === 'function') {
    const key = `${SENT_KEY_PREFIX}${transactionId}`
    let alreadySent = false
    try {
      if (window.localStorage.getItem(key)) {
        alreadySent = true
      } else {
        window.localStorage.setItem(key, '1')
      }
    } catch {
      // Storage blocked: rely on transaction_id dedupe in Google Ads.
    }

    if (!alreadySent) {
      window.gtag('event', 'conversion', {
        send_to: PURCHASE_SEND_TO,
        transaction_id: transactionId,
        ...(typeof value === 'number' && value > 0 ? { value, currency: 'ILS' } : {}),
      })
    }
  }

  trackGaPurchase(transactionId, value)
}

/** Google Ads «Отправка формы». Fires once per submission. */
export function trackAdsLead(transactionId: string) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function' || !transactionId) return

  const key = `${LEAD_KEY_PREFIX}${transactionId}`
  try {
    if (window.localStorage.getItem(key)) return
    window.localStorage.setItem(key, '1')
  } catch {
    // Storage blocked: rely on transaction_id dedupe in Google Ads.
  }

  window.gtag('event', 'conversion', {
    send_to: LEAD_SEND_TO,
    transaction_id: transactionId,
    value: 1,
    currency: 'ILS',
  })
}

/** Meta Pixel standard event «Lead». Fires once per submission. */
export function trackMetaLead(transactionId: string, contentName = 'free_audit') {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function' || !transactionId) return

  const key = `${META_LEAD_KEY_PREFIX}${transactionId}`
  try {
    if (window.localStorage.getItem(key)) return
    window.localStorage.setItem(key, '1')
  } catch {
    // Storage blocked: fire once per call site success path.
  }

  window.fbq('track', 'Lead', { content_name: contentName }, { eventID: transactionId })
}

/** `ownLead` comes from `/api/contact`: our own test submission, so Meta gets no `Lead` (PIT-209). */
type LeadTrackOptions = { ownLead?: boolean }

/**
 * Free-audit success: Google Ads + GA4 qualify_lead + Meta Lead (same transaction id).
 * `leak_calc` (calculator LP) gets its own GA4 lead_source and Meta content_name.
 */
export function trackFreeAuditLead(
  transactionId: string,
  leadChannel?: AuditLeadChannel | null,
  options?: LeadTrackOptions,
) {
  withAnalyticsConsent(() => sendFreeAuditLead(transactionId, leadChannel, options))
}

function sendFreeAuditLead(
  transactionId: string,
  leadChannel?: AuditLeadChannel | null,
  options?: LeadTrackOptions,
) {
  trackAdsLead(transactionId)
  // AI-audit landing shares leadChannel=leak_calc with the calculator; GA4 tells them apart by lead_source.
  const aiAuditLp =
    typeof window !== 'undefined' &&
    (/^ai-audit-(en|ru|he)\./.test(window.location.hostname) || window.location.pathname.startsWith('/lp/audit/leak/'))
  trackGaLead(transactionId, {
    leadSource: aiAuditLp ? 'ai_audit' : leadChannel === 'leak_calc' ? 'leak_calc' : 'audit',
    planSlug: 'audit-free',
  })
  if (!options?.ownLead) {
    trackMetaLead(
      transactionId,
      metaLeadContentName({ source: 'audit', planSlug: 'audit-free', leadChannel }),
    )
  }
  trackLinkedInLead(transactionId)
}

/** LinkedIn conversion «audit_submit», once per submission (only after Accept, like the calls above). */
function trackLinkedInLead(transactionId: string) {
  if (typeof window === 'undefined' || !transactionId) return
  try {
    const key = `${LINKEDIN_LEAD_KEY_PREFIX}${transactionId}`
    if (window.localStorage.getItem(key)) return
    window.localStorage.setItem(key, '1')
  } catch {
    // Storage blocked: fire once per call site success path.
  }
  trackLinkedInConversion('audit_submit')
}

/** Package order lead (/order/free-start, /order/enterprise-custom, etc.). */
export function trackOrderLead(transactionId: string, planSlug: string, options?: LeadTrackOptions) {
  if (planSlug === 'audit-free') {
    trackFreeAuditLead(transactionId, null, options)
    return
  }
  withAnalyticsConsent(() => {
    trackAdsLead(transactionId)
    trackGaLead(transactionId, {
      leadSource: 'order',
      planSlug,
      closeConvert: true,
    })
    if (!options?.ownLead) trackMetaLead(transactionId, planSlug || 'order_lead')
  })
}

/** Contact form / modal lead (/contacts or ContactModal). */
export function trackContactLead(transactionId: string, source = 'contact', options?: LeadTrackOptions) {
  withAnalyticsConsent(() => {
    trackAdsLead(transactionId)
    trackGaLead(transactionId, { leadSource: source })
    if (!options?.ownLead) trackMetaLead(transactionId, source)
  })
}
