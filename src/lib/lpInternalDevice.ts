/**
 * Own devices are left out of the landing log (`lp-events`): `GET /api/lp-internal` sets this cookie,
 * `POST /api/lp-event` drops events that carry it, and forms sent from it give Meta no `Lead` (`ownLead.ts`).
 * Visitors never get it.
 * Set by the server (HttpOnly): Safari deletes cookies written from JS after 7 days.
 */
export const LP_INTERNAL_COOKIE = 'erythro_internal'

/** Browsers cap cookie life at 400 days. */
export const LP_INTERNAL_MAX_AGE = 400 * 86_400

/** One cookie for erythro.ai and every ai-audit-* subdomain; host-only elsewhere (localhost, Vercel preview). */
export function lpInternalCookieDomain(host: string): string | undefined {
  return /(^|\.)erythro\.ai$/i.test(host) ? '.erythro.ai' : undefined
}
