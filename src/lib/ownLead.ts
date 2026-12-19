import { LP_INTERNAL_COOKIE } from '@/lib/lpInternalDevice'

/**
 * Own test submissions: saved and processed like any other, but never sent to Meta as `Lead` (PIT-209).
 * `test_event_code` is not a substitute: Meta does not drop such events, it still uses them for targeting and
 * measurement, and the browser Pixel has no such parameter.
 * Server only — keep the list of own mailboxes out of the client bundle.
 */
const OWN_DOMAIN_RE = /(^|\.)erythro\.ai$/i

/** Own mailboxes outside @erythro.ai, Gmail names without dots and `+tag` (Gmail ignores both). */
const OWN_GMAIL = new Set(['erythroai', 'webmechanik', 'redhotbeardil'])

export type OwnLeadReason = 'own_device' | 'own_email' | 'own_website'

function isOwnEmail(email: string | null | undefined): boolean {
  const [name, domain] = (email ?? '').trim().toLowerCase().split('@')
  if (!name || !domain) return false
  if (OWN_DOMAIN_RE.test(domain)) return true
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return false
  return OWN_GMAIL.has(name.split('+')[0].replace(/\./g, ''))
}

function isOwnWebsite(website: string | null | undefined): boolean {
  const raw = website?.trim()
  if (!raw) return false
  try {
    return OWN_DOMAIN_RE.test(new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname)
  } catch {
    return false
  }
}

/** Why the submission is our own test, or null for a real lead. */
export function ownLeadReason(
  cookies: { has(name: string): boolean },
  input: { email?: string | null; website?: string | null },
): OwnLeadReason | null {
  if (cookies.has(LP_INTERNAL_COOKIE)) return 'own_device'
  if (isOwnEmail(input.email)) return 'own_email'
  if (isOwnWebsite(input.website)) return 'own_website'
  return null
}
