import { hasAcceptedConsent } from '@/lib/privacyConsent'
import { isProductionAnalyticsHost } from '@/lib/vercelHost'

/**
 * LinkedIn Insight Tag + conversion events for LinkedIn Ads (campaign Cold-Audit-IL-EN,
 * plan: docs/reports/linkedin-ads-launch-plan.md).
 *
 * The Insight Tag has no consent mode (unlike gtag / fbq), so it is injected only after the cookie banner
 * is accepted, and only on production hosts (erythro.ai, *.erythro.ai). Empty IDs below → every call is a no-op.
 *
 * IDs come from Campaign Manager, ad account "Erythro.ai" (558736738):
 * - partner ID: Measure → Insight Tag;
 * - conversion IDs: Measure → Conversion tracking → Website conversion, method "Event-specific".
 */
export const LINKEDIN_PARTNER_ID = '10239938'

export const LINKEDIN_CONVERSION_IDS = {
  /** Free audit accepted by the server (AuditLpForm, after a successful response — not on the submit click). */
  audit_submit: '32779322',
  /** Any WhatsApp link click on the AI-audit landing (header, FAQ, result, floating button). */
  wa_click: '32779330',
} as const

export type LinkedInConversion = keyof typeof LINKEDIN_CONVERSION_IDS

type Lintrk = ((action: string, data: Record<string, unknown>) => void) & { q?: unknown[] }

declare global {
  interface Window {
    lintrk?: Lintrk
    _linkedin_partner_id?: string
    _linkedin_data_partner_ids?: string[]
    __ERYTHRO_LI_LOADED__?: boolean
  }
}

function canTrack(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(LINKEDIN_PARTNER_ID) &&
    isProductionAnalyticsHost(window.location.hostname) &&
    hasAcceptedConsent()
  )
}

/** Inject the Insight Tag once (official snippet, as code). No-op without consent, ID or production host. */
export function loadLinkedInInsight(): void {
  if (!canTrack() || window.__ERYTHRO_LI_LOADED__) return
  window.__ERYTHRO_LI_LOADED__ = true
  window._linkedin_partner_id = LINKEDIN_PARTNER_ID
  window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || []
  window._linkedin_data_partner_ids.push(LINKEDIN_PARTNER_ID)
  if (!window.lintrk) {
    const queue: unknown[] = []
    const stub = ((a: string, b: Record<string, unknown>) => {
      queue.push([a, b])
    }) as Lintrk
    stub.q = queue
    window.lintrk = stub
  }
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://snap.licdn.com/li.lms-analytics/insight.min.js'
  document.head.appendChild(script)
}

/** Fire a LinkedIn conversion (queued until insight.min.js loads). No-op without consent or ID. */
export function trackLinkedInConversion(name: LinkedInConversion): void {
  const id = LINKEDIN_CONVERSION_IDS[name]
  if (!id || !canTrack()) return
  loadLinkedInInsight()
  try {
    window.lintrk?.('track', { conversion_id: Number(id) })
  } catch {
    // blocked by an extension / script error
  }
}

/**
 * Referrer hosts of a click on LinkedIn: the site (incl. `linkedin.com/safety/go` redirects), its short links,
 * and the Android app (Chrome reports `android-app://com.linkedin.android/`).
 */
const LINKEDIN_REFERRER_HOST = /(^|\.)linkedin\.com$|^lnkd\.in$|^com\.linkedin\.android$/

/** True when `document.referrer` is a LinkedIn page or app. */
export function isLinkedInReferrer(referrer: string): boolean {
  if (!referrer) return false
  try {
    return LINKEDIN_REFERRER_HOST.test(new URL(referrer).hostname.toLowerCase())
  } catch {
    return false
  }
}

/**
 * True when the visit came from LinkedIn: `utm_source=linkedin` (any case — LinkedIn's default is "LinkedIn"),
 * or no `utm_source` at all and a LinkedIn referrer. The fallback covers links LinkedIn strips UTM from
 * (profile "Featured" cards keep only the page's `og:url`). The LinkedIn iOS app usually sends no referrer.
 */
export function isLinkedInTraffic(): boolean {
  if (typeof window === 'undefined') return false
  const source =
    window.__ERYTHRO_INITIAL_UTM__?.campaign_source ||
    new URLSearchParams(window.location.search).get('utm_source') ||
    ''
  if (source) return source.trim().toLowerCase() === 'linkedin'
  return isLinkedInReferrer(document.referrer)
}

/** Source marker appended to the prefilled WhatsApp text, so a chat can be traced back to the LinkedIn campaign. */
export const WA_LINKEDIN_REF = 'Ref: LI'

export function withWaLeadRef(text: string, fromLinkedIn: boolean): string {
  if (!text || !fromLinkedIn) return text
  return `${text}\n\n${WA_LINKEDIN_REF}`
}
