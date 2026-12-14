/**
 * Server-side validation of one AI-audit landing funnel event (`POST /api/lp-event`).
 * Pure functions — unit-testable without Payload. Client side: `src/lib/lpFunnelLog.ts`.
 */

export const LP_FUNNEL_EVENTS = [
  'lp_view',
  'lp_leave',
  'lp_step',
  'form_start',
  'whatsapp_click',
  'lp_cta_click',
  'promo_video',
  'lang_switch',
  'audit_submit',
  // action: shown | accepted | declined (CookieConsent)
  'cookie_banner',
] as const

export type LpFunnelEventName = (typeof LP_FUNNEL_EVENTS)[number]

/** Event detail keys we keep; anything else is dropped. */
const DATA_KEYS = new Set([
  'step',
  'placement',
  'cta',
  'label',
  'target',
  'action',
  'video',
  'report_id',
  'submission_id',
  'sec',
  'scroll',
  'lang',
  'mode',
])

const AI_AUDIT_HOST = /^ai-audit-(en|ru|he)\.erythro\.ai$/
const LP_PATH = /^\/lp\/audit\/leak\/(en|ru|he)(\/|$)/
const DEV_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/
const BOT_UA =
  // `bot` covers LinkedInBot; the LinkedIn in-app browser ("[LinkedInApp]") is a real visitor and must pass.
  /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|quora link|whatsapp\/|python-requests|curl\/|wget\//i

export type LpFunnelRow = {
  event: LpFunnelEventName
  visit: string
  host: string
  path: string
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  utmContent: string | null
  utmTerm: string | null
  referrer: string | null
  country: string | null
  device: 'mobile' | 'tablet' | 'desktop'
  data: Record<string, string | number> | null
}

export type LpFunnelContext = {
  host: string
  userAgent: string
  country: string | null
  allowDevHosts: boolean
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  // Drop control characters, collapse whitespace.
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return clean ? clean.slice(0, max) : null
}

export function isBotUserAgent(ua: string): boolean {
  return !ua.trim() || BOT_UA.test(ua)
}

export function deviceFromUserAgent(ua: string): LpFunnelRow['device'] {
  if (/ipad|tablet|kindle|silk|playbook/i.test(ua) || (/android/i.test(ua) && !/mobi/i.test(ua))) return 'tablet'
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile'
  return 'desktop'
}

/** True when the request comes from the AI-audit landing (subdomain or internal path; localhost only in dev). */
export function isLpFunnelOrigin(host: string, path: string, allowDevHosts: boolean): boolean {
  const h = host.toLowerCase()
  if (AI_AUDIT_HOST.test(h)) return true
  if (!LP_PATH.test(path)) return false
  if (h === 'erythro.ai' || h === 'www.erythro.ai') return true
  return allowDevHosts && DEV_HOST.test(h)
}

/** Parses a beacon body. Returns null for anything that is not a valid landing event (caller answers 400). */
export function parseLpFunnelEvent(raw: string, ctx: LpFunnelContext): LpFunnelRow | null {
  if (!raw || raw.length > 4096) return null
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return null
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const b = body as Record<string, unknown>

  const event = typeof b.e === 'string' ? b.e : ''
  if (!(LP_FUNNEL_EVENTS as readonly string[]).includes(event)) return null
  const visit = typeof b.v === 'string' ? b.v : ''
  if (!/^[a-z0-9]{10,24}$/.test(visit)) return null

  const path = (text(b.path, 200) || '/').split('?')[0].split('#')[0]
  if (!isLpFunnelOrigin(ctx.host, path, ctx.allowDevHosts)) return null

  const utm = b.utm && typeof b.utm === 'object' && !Array.isArray(b.utm) ? (b.utm as Record<string, unknown>) : {}
  const refRaw = text(b.ref, 120)
  const referrer = refRaw && /^[a-z0-9.-]+$/i.test(refRaw) ? refRaw.toLowerCase() : null

  let data: Record<string, string | number> | null = null
  if (b.d && typeof b.d === 'object' && !Array.isArray(b.d)) {
    for (const [k, v] of Object.entries(b.d as Record<string, unknown>)) {
      if (!DATA_KEYS.has(k)) continue
      const val = typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * 100) / 100 : null) : text(v, 80)
      if (val === null) continue
      ;(data ||= {})[k] = val
    }
  }

  return {
    event: event as LpFunnelEventName,
    visit,
    host: ctx.host.toLowerCase().slice(0, 100),
    path,
    utmSource: text(utm.source, 100),
    utmMedium: text(utm.medium, 100),
    utmCampaign: text(utm.campaign, 100),
    utmContent: text(utm.content, 100),
    utmTerm: text(utm.term, 100),
    referrer,
    country: ctx.country && /^[A-Z]{2}$/.test(ctx.country) ? ctx.country : null,
    device: deviceFromUserAgent(ctx.userAgent),
    data,
  }
}
