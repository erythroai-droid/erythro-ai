import { readCampaignConfigParams } from '@/lib/adsConversion'

/**
 * Cookieless funnel log of the AI-audit landing → `POST /api/lp-event` → Payload `lp-events`.
 *
 * Runs whether or not the cookie banner was accepted (GA4 / LinkedIn / Vercel Analytics wait for consent,
 * so a paid click that never presses Accept was invisible). Nothing is stored on the device: the visit code
 * lives in this module's memory, one page load = one visit. Server validation: `src/lib/lpFunnelEvent.ts`.
 */

const ENDPOINT = '/api/lp-event'
/** Hard cap per page load (promo video events can be chatty). */
const MAX_EVENTS = 80
const MAX_LEAVE_EVENTS = 3

let visitId = ''
let sent = 0
let started = false

/** `en` | `ru` | `he` on the AI-audit landing (subdomain or internal path), else ''. */
export function lpLocale(): string {
  if (typeof window === 'undefined') return ''
  const m =
    window.location.hostname.match(/^ai-audit-(en|ru|he)\./) || window.location.pathname.match(/\/lp\/audit\/leak\/(en|ru|he)/)
  return m ? m[1] : ''
}

function visit(): string {
  if (!visitId) {
    const bytes = new Uint8Array(8)
    crypto.getRandomValues(bytes)
    visitId = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('')
  }
  return visitId
}

function referrerHost(): string {
  try {
    if (!document.referrer) return ''
    const host = new URL(document.referrer).hostname
    return host === window.location.hostname ? '' : host
  } catch {
    return ''
  }
}

function send(body: string): void {
  try {
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return
  } catch {
    // fall through to fetch
  }
  try {
    void fetch(ENDPOINT, {
      method: 'POST',
      body,
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    }).catch(() => {})
  } catch {
    // offline / blocked — the log is best-effort
  }
}

/** One funnel row. No-op outside the landing, in the dev `?preview=` mode and after MAX_EVENTS. */
export function logLpFunnel(name: string, params: Record<string, string | number | undefined> = {}): void {
  if (typeof window === 'undefined' || !lpLocale() || sent >= MAX_EVENTS) return
  const q = new URLSearchParams(window.location.search)
  if (q.has('preview')) return
  sent += 1
  const c = readCampaignConfigParams()
  const d: Record<string, string | number> = {}
  // Demo report (?sample=1) and report links from emails (?report=) are not the cold funnel — mark them.
  if (q.has('sample')) d.mode = 'sample'
  else if (q.has('report')) d.mode = 'report_link'
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') d[k] = v
  send(
    JSON.stringify({
      e: name,
      v: visit(),
      path: window.location.pathname,
      ref: referrerHost(),
      utm: {
        source: c.campaign_source,
        medium: c.campaign_medium,
        campaign: c.campaign_name,
        content: c.campaign_content,
        term: c.campaign_term,
      },
      d,
    }),
  )
}

/**
 * Call once on landing mount: sends `lp_view`, then `lp_leave` (seconds on page + max scroll %) each time
 * the page is hidden — tab switch, app switch to WhatsApp, close — up to MAX_LEAVE_EVENTS times.
 */
export function startLpFunnel(): void {
  if (started || typeof window === 'undefined' || !lpLocale()) return
  started = true
  const t0 = performance.now()
  let maxScroll = 0
  let leaves = 0
  let raf = 0

  const measure = () => {
    raf = 0
    const doc = document.documentElement
    const total = Math.max(doc.scrollHeight, 1)
    const pct = Math.min(100, Math.round(((window.scrollY + window.innerHeight) / total) * 100))
    if (pct > maxScroll) maxScroll = pct
  }
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(measure)
  }
  const onHidden = () => {
    if (document.visibilityState !== 'hidden' || leaves >= MAX_LEAVE_EVENTS) return
    leaves += 1
    measure()
    logLpFunnel('lp_leave', { sec: Math.round((performance.now() - t0) / 1000), scroll: maxScroll })
  }

  measure()
  logLpFunnel('lp_view', { lang: document.documentElement.lang || lpLocale() })
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('visibilitychange', onHidden)
}
