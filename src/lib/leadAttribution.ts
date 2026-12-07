import { sanitizePlainText } from '@/lib/contactSanitize'

/** Traffic source of a lead, saved on `contact-submissions`. Read in the browser by `readLeadAttribution`. */
export type LeadAttribution = {
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  utmTerm?: string
  utmId?: string
  /** Host only, e.g. `www.linkedin.com`. */
  referrer?: string
}

const UTM_KEYS = ['utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm', 'utmId'] as const
const MAX_LEN = 100

/** Validates the `attribution` object of a form POST. Never fails: bad or empty values are dropped. */
export function sanitizeLeadAttribution(raw: unknown): LeadAttribution {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const input = raw as Record<string, unknown>
  const out: LeadAttribution = {}
  for (const key of UTM_KEYS) {
    const value = sanitizePlainText(input[key], MAX_LEN)
    if (value) out[key] = value
  }
  // LinkedIn's default tag is "LinkedIn", our own links use "linkedin" — keep one source.
  if (out.utmSource) out.utmSource = out.utmSource.toLowerCase()
  const referrer = sanitizePlainText(input.referrer, MAX_LEN).toLowerCase()
  if (/^[a-z0-9.-]+$/.test(referrer)) out.referrer = referrer
  return out
}
