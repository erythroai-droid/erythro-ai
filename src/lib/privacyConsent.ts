export const CONSENT_COOKIE = 'cookie_consent'
export const CONSENT_ACCEPTED = 'accepted'
export const CONSENT_DECLINED = 'declined'
export const CONSENT_EVENT = 'erythro:cookie-consent-changed'
export const CONSENT_OPEN_EVENT = 'erythro:cookie-consent-open'

export type ConsentValue = typeof CONSENT_ACCEPTED | typeof CONSENT_DECLINED

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const value = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${name}=`))
    ?.split('=')
    .slice(1)
    .join('=')
  return value ? decodeURIComponent(value) : null
}

export function getConsentValue(): ConsentValue | null {
  const value = readCookie(CONSENT_COOKIE)
  return value === CONSENT_ACCEPTED || value === CONSENT_DECLINED ? value : null
}

/**
 * AI-audit ad landings (`ai-audit-{en,ru,he}.erythro.ai`) have no cookie banner (owner decision 2026-12-14,
 * PIT-202): the banner and the policy live on erythro.ai, and every tag runs on the landing from the first
 * page view. The same regex drives the head script (`AnalyticsBootstrap.tsx`).
 */
export const NO_BANNER_LP_HOST_RE = /^ai-audit-(en|ru|he)\.erythro\.ai$/

export function isNoBannerLpHost(hostname: string | null | undefined): boolean {
  return NO_BANNER_LP_HOST_RE.test((hostname || '').toLowerCase())
}

/** Accept in the banner — or an AI-audit landing, where tags run without one (an old Decline is ignored there). */
export function hasAcceptedConsent(): boolean {
  if (typeof window !== 'undefined' && isNoBannerLpHost(window.location.hostname)) return true
  return getConsentValue() === CONSENT_ACCEPTED
}

export function setConsentValue(value: ConsentValue) {
  if (typeof document === 'undefined') return
  document.cookie = `${CONSENT_COOKIE}=${value}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: value }))
}

export function openConsentSettings() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))
}

function expireCookie(name: string, domain?: string) {
  if (typeof document === 'undefined') return
  const domainPart = domain ? `; domain=${domain}` : ''
  document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; samesite=lax${domainPart}`
}

export function clearAnalyticsCookies() {
  if (typeof document === 'undefined') return
  const host = window.location.hostname
  const domainParts = host.split('.')
  const domains = new Set<string | undefined>([undefined, host])

  if (domainParts.length >= 2) {
    domains.add(`.${domainParts.slice(-2).join('.')}`)
  }

  for (const domain of domains) {
    expireCookie('_ga', domain)
    expireCookie('_gid', domain)
    expireCookie('_gat', domain)
    expireCookie('_ga_F3BTVWGDRS', domain)
    expireCookie('_gcl_au', domain)
    expireCookie('_gcl_aw', domain)
    expireCookie('_gcl_dc', domain)
    expireCookie('_gcl_gb', domain)
    expireCookie('_fbp', domain)
    expireCookie('_fbc', domain)
    // LinkedIn Insight Tag first-party cookies.
    expireCookie('li_fat_id', domain)
    expireCookie('li_giant', domain)
  }
}
