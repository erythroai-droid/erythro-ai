import type { AuditLpLocale } from '@/lib/auditLp'

/** First-screen copy that repeats the ad the visitor clicked. Everything below the hero stays the same. */
export type LeakLpAdHero = {
  kicker: string
  l1: string
  l2: string
  sub: string
  formHeading: string
  formSub: string
}

const FORM_SUB = 'Enter your website and email — we check mobile speed, lead forms and what to fix first.'

// LinkedIn banners (2026-12-08), EN only. Headline and first sentence of `sub` are the banner text word for word.
const SAFE: LeakLpAdHero = {
  kicker: 'Free audit · Speed & forms',
  l1: 'Your ads work.',
  l2: 'Your website leaks the leads.',
  sub: 'See where paid clicks drop before the form — in 5 min. We test mobile speed and lead forms, then rank every fix by its impact.',
  formHeading: 'See where clicks drop',
  formSub: FORM_SUB,
}

const WALLET: LeakLpAdHero = {
  kicker: 'Free audit · Speed & forms',
  l1: 'Paid clicks up.',
  l2: 'Conversions down?',
  sub: 'Find what’s leaking leads on your landing page. We test mobile speed and lead forms, then rank every fix by its impact — in 5 min.',
  formHeading: 'Find what’s leaking leads',
  formSub: FORM_SUB,
}

/** `utm_content=ad_leak_wallet*` → wallet banner, any other `ad_leak_*` → safe banner, anything else → default hero. */
export function leakLpAdHero(locale: AuditLpLocale, utmContent: string | string[] | undefined): LeakLpAdHero | null {
  if (locale !== 'en') return null
  const content = (Array.isArray(utmContent) ? utmContent[0] : utmContent)?.trim().toLowerCase() ?? ''
  if (!content.startsWith('ad_leak_')) return null
  return content.startsWith('ad_leak_wallet') ? WALLET : SAFE
}
