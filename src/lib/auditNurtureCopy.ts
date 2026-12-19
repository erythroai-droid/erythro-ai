/**
 * Free audit → follow-up series to a free report review: copy, letter builder, schedule.
 * Pure module (no DB / SMTP) so it can be unit-tested and previewed.
 * Sending, stop rules and cron: `src/lib/auditNurture.ts`.
 * Design: docs/architecture/audit-nurture-funnel.md.
 */
import {
  ENGINEER_HOUR_ILS,
  reportSprintAreas,
  reportSprintPriceIls,
  type AuditPillars,
} from '@/lib/revenueLeak'
import {
  MAIL_SIGNATURE_RULE_TEXT,
  MAIL_SIGNATURE_WHATSAPP_DISPLAY,
  MAIL_SIGNER_NAME,
  mailSignatureHtml,
  mailSignatureParts,
} from '@/lib/mailSignature'
import {
  buildDesignedMail,
  mailDesignButton,
  mailDesignHeading,
  mailDesignPara,
  MAIL_DESIGN_FOOTER_LINK_STYLE,
  MAIL_DESIGN_LINK_STYLE,
} from '@/lib/mailDesign'

export type NurtureLocale = 'en' | 'ru' | 'he'
/**
 * 1 = findings + our numbers + small first job (analytics), 2 = Pro with the full SEO audit (₪390 / 72h),
 * 3 = last letter: gift banners + «we can do it for you». Until 2026-12-17 the series had 5 letters.
 */
export type NurtureStep = 1 | 2 | 3
export type NurturePillar = keyof AuditPillars

/** Version of the opt-out checkbox text in the audit form (consent record on the submission). */
export { MAIL_OPT_OUT_NOTICE_VERSION as NURTURE_NOTICE_VERSION } from '@/lib/mailOptOutCopy'

/** Off until `AUDIT_NURTURE_ENABLED=1` on Vercel Production. */
export function isAuditNurtureEnabled(): boolean {
  const v = process.env.AUDIT_NURTURE_ENABLED?.trim().toLowerCase()
  return v === '1' || v === 'true' || v === 'on'
}

/**
 * Schedule (2026-12-18, was days 1 / 3 / 7 from the report):
 * - letter 1 — 45 min after the report email (enrollment ≈ report time), any hour, any day:
 *   the client has just asked for the audit and is still reading it;
 * - letter 2 — the first morning window (09:00–11:59 Israel) at least 8 h after letter 1;
 * - letter 3 — the morning window two Israel calendar days after letter 2 (and ≥ 20 h after it).
 * Letters 2–3 never go on Saturday (→ Sunday).
 */
export const NURTURE_FIRST_LETTER_DELAY_MS = 45 * 60_000
export const NURTURE_STEP_GAP: Record<2 | 3, { dayOffset: number; minGapMs: number }> = {
  2: { dayOffset: 0, minGapMs: 8 * 60 * 60 * 1000 },
  3: { dayOffset: 2, minGapMs: 20 * 60 * 60 * 1000 },
}
export const NURTURE_LAST_STEP: NurtureStep = 3
/** Lead status «offer sent»: this many days of silence → the final letter (gift). */
export const NURTURE_SILENCE_DAYS = 7
/** How the final letter reaches the client: email, or the team sends it by hand in WhatsApp. */
export type NurtureChannel = 'email' | 'whatsapp'
/** Final letter opening: the series ran out (never talked) or the client went quiet after our answer. */
export type NurtureFinalVariant = 'series' | 'after_talk'

/** All scales at or above this → «site is in good shape» angle in letter 1. */
export const NURTURE_GOOD_SCORE = 85

export const NURTURE_WHATSAPP_DISPLAY = MAIL_SIGNATURE_WHATSAPP_DISPLAY
export const NURTURE_WHATSAPP_DIGITS = '972505308305'

const DAY_MS = 24 * 60 * 60 * 1000
const TZ = 'Asia/Jerusalem'
/** Send window start, Israel time; each lead gets a stable minute inside a 2-hour window. */
const WINDOW_START_HOUR = 9
const WINDOW_MINUTES = 120
/** Never two letters closer than this, even after delays. */
const MIN_GAP_MS = 20 * 60 * 60 * 1000

/* ------------------------------------------------------------------ schedule */

type ZonedParts = { y: number; mo: number; d: number; h: number; mi: number; weekday: string }

const zonedFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
})

function zonedParts(ms: number): ZonedParts {
  const parts = zonedFormat.formatToParts(new Date(ms))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    y: Number(get('year')),
    mo: Number(get('month')),
    d: Number(get('day')),
    h: Number(get('hour')) % 24,
    mi: Number(get('minute')),
    weekday: get('weekday'),
  }
}

/** Israel wall-clock time → UTC ms (the offset is taken at that moment, so DST is handled). */
function israelTimeToUtc(y: number, mo: number, d: number, h: number, mi: number): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const p = zonedParts(guess)
  const offset = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - guess
  return guess - offset
}

/** Series morning window (letters 2–3): 09:00–11:59 Israel time. */
const SERIES_WINDOW_MINUTES = 180

/**
 * When a series letter is due (see `NURTURE_STEP_GAP`).
 * - Step 1: `startMs` (enrollment ≈ report email) + 45 min, any hour.
 * - Steps 2–3: from `prevSentMs` (the previous letter), in the morning window 09:00–11:59 Israel
 *   time: a stable minute per lead, moved later inside the window when the gap requires it;
 *   never on Saturday (→ Sunday). Friday mornings are fine: the quiet time is Friday 14:00 – Saturday 20:00.
 * Never earlier than `nowMs` + 30 min (cron delays never fire a letter in a burst).
 */
export function computeNurtureDueAt(input: {
  step: NurtureStep
  /** Series start (≈ report email); used for step 1. */
  startMs: number
  /** When the previous letter went out; used for steps 2–3 (falls back to `startMs`). */
  prevSentMs?: number | null
  seed: number
  nowMs: number
}): number {
  const soon = input.nowMs + 30 * 60_000
  if (input.step === 1) return Math.max(input.startMs + NURTURE_FIRST_LETTER_DELAY_MS, soon)
  const gap = NURTURE_STEP_GAP[input.step]
  const prev = input.prevSentMs ?? input.startMs
  const notBefore = Math.max(soon, prev + gap.minGapMs)
  const minuteInWindow = Math.abs(Math.trunc(input.seed)) % SERIES_WINDOW_MINUTES
  const base = zonedParts(prev)
  let day = Date.UTC(base.y, base.mo - 1, base.d) + gap.dayOffset * DAY_MS
  for (let i = 0; i < 21; i++) {
    const cal = new Date(day)
    const windowStart = israelTimeToUtc(cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate(), WINDOW_START_HOUR, 0)
    const windowEnd = windowStart + SERIES_WINDOW_MINUTES * 60_000
    const at = Math.max(windowStart + minuteInWindow * 60_000, notBefore)
    if (zonedParts(windowStart).weekday !== 'Sat' && at < windowEnd) return at
    day += DAY_MS
  }
  return notBefore
}

/** Final letter after «offer sent»: start + 7 days, 09:00–10:59 Israel, never on Saturday. */
export function computeFinalLetterDueAt(input: { statusAtMs: number; seed: number; nowMs: number }): number {
  return computeDueAfterDays({
    startMs: input.statusAtMs,
    days: NURTURE_SILENCE_DAYS,
    seed: input.seed,
    notBeforeMs: nurtureNotBefore(input.nowMs, null),
  })
}

function computeDueAfterDays(input: { startMs: number; days: number; seed: number; notBeforeMs: number }): number {
  const minuteInWindow = Math.abs(Math.trunc(input.seed)) % WINDOW_MINUTES
  const base = zonedParts(input.startMs + input.days * DAY_MS)
  let day = Date.UTC(base.y, base.mo - 1, base.d)
  for (let i = 0; i < 21; i++) {
    const cal = new Date(day)
    const at =
      israelTimeToUtc(cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate(), WINDOW_START_HOUR, 0) +
      minuteInWindow * 60_000
    const weekday = zonedParts(at).weekday
    if (weekday !== 'Sat' && at >= input.notBeforeMs) return at
    day += DAY_MS
  }
  return input.notBeforeMs
}

/** Earliest allowed moment for the next letter (cron delays never stack two letters together). */
export function nurtureNotBefore(nowMs: number, lastSentMs: number | null): number {
  const soon = nowMs + 30 * 60_000
  return lastSentMs != null ? Math.max(soon, lastSentMs + MIN_GAP_MS) : soon
}

/* ------------------------------------------------------------------ audit data */

export type NurtureAuditData = {
  site: string
  score: number | null
  pillars: AuditPillars | null
  /** Lighthouse mobile performance 0–100. */
  mobilePerf: number | null
  /** Lighthouse mobile LCP display value, e.g. «9.1 s». */
  lcp: string | null
  /** «Visibility in Google» block of the audit (customer searches, top-10); null when not run. */
  search?: NurtureSearchData | null
  /** Analytics / ad pixels found on the audited page; null when the audit has no list. */
  tracking?: NurtureTrackingData | null
}

export type NurtureSearchData = {
  /** Customer searches checked (brand searches excluded). */
  checked: number
  /** Of those, how many have the site in Google's top 10. */
  inTop10: number
}

export type NurtureTrackingData = {
  ga4: boolean
  metaPixel: boolean
  /** Microsoft Clarity or Hotjar. */
  clickMap: boolean
  /** Google Tag Manager: GA4 / pixels may sit inside it, so they are not called missing. */
  gtm: boolean
}

/** `auditSummary.searchVisibility` (worker `pickSearchVisibility`) → letter 1 numbers. */
export function nurtureSearchFromSummary(searchVisibility: unknown): NurtureSearchData | null {
  if (!searchVisibility || typeof searchVisibility !== 'object') return null
  const sv = searchVisibility as { status?: unknown; queries?: unknown }
  if (sv.status != null && String(sv.status).toUpperCase() !== 'OK') return null
  if (!Array.isArray(sv.queries)) return null
  let checked = 0
  let inTop10 = 0
  for (const q of sv.queries as Array<{ brand?: unknown; position?: unknown }>) {
    if (!q || q.brand) continue
    checked++
    const pos = Number(q.position)
    if (q.position != null && Number.isFinite(pos) && pos >= 1 && pos <= 10) inTop10++
  }
  return checked > 0 ? { checked, inTop10 } : null
}

/** `auditSummary.detectedTechnologies` (names from the audit) → what the letter-1 offer is about. */
export function nurtureTrackingFromTechnologies(list: unknown): NurtureTrackingData | null {
  if (!Array.isArray(list)) return null
  const names = new Set(list.map((v) => String(v)))
  return {
    ga4: names.has('Google Analytics 4'),
    metaPixel: names.has('Meta Pixel'),
    clickMap: names.has('Microsoft Clarity') || names.has('Hotjar'),
    gtm: names.has('Google Tag Manager'),
  }
}

type TrackingGap = 'ga4' | 'metaPixel' | 'clickMap'

/** What we did not find. GA4 is not called missing behind GTM (it often loads from there). */
function trackingGaps(t: NurtureTrackingData): TrackingGap[] {
  const gaps: TrackingGap[] = []
  if (!t.ga4 && !t.gtm) gaps.push('ga4')
  if (!t.metaPixel) gaps.push('metaPixel')
  if (!t.clickMap) gaps.push('clickMap')
  return gaps
}

/** Business priority for ties: speed and forms cost inquiries first. */
const PILLAR_ORDER: NurturePillar[] = ['speed', 'leads', 'ai', 'seo', 'security']

export function weakestPillar(pillars: AuditPillars | null): { key: NurturePillar; score: number } | null {
  if (!pillars) return null
  let best: { key: NurturePillar; score: number } | null = null
  for (const key of PILLAR_ORDER) {
    const score = pillars[key]
    if (!Number.isFinite(score)) continue
    if (!best || score < best.score) best = { key, score }
  }
  return best
}

export function isGoodShape(pillars: AuditPillars | null): boolean {
  const weak = weakestPillar(pillars)
  return weak != null && weak.score >= NURTURE_GOOD_SCORE
}

/* ------------------------------------------------------------------ letter 1: priced first job */

/**
 * Small first jobs from the approved price list (`docs/reports/quick-wins-pricing-2026-12.md`, 2026-12-17):
 * final price in ₪ (no VAT is added), working days. Paid only after the «after» check passes; no prepayment.
 * Job 5 (language version) is not picked automatically — the audit has no signal for it.
 */
export type NurtureOffer = 'analytics' | 'speed' | 'leads' | 'ai'

/**
 * One sprint area on its own (decision 2026-12-18: letter 1 = the report's sprint + one job as a start).
 * In the sprint an area costs ₪600 (`ENGINEER_HOUR_ILS`); alone it costs more, so the whole sprint is the better deal.
 */
export const NURTURE_SINGLE_AREA_PRICE_ILS = 900

export const NURTURE_OFFERS: Record<NurtureOffer, { priceIls: number; days: number; teamName: string }> = {
  // Not part of the sprint (the report does not fix tracking): own price from the price list.
  analytics: { priceIls: 1490, days: 2, teamName: 'Аналитика для рекламы' },
  speed: { priceIls: NURTURE_SINGLE_AREA_PRICE_ILS, days: 3, teamName: 'Быстрая главная на телефоне' },
  leads: { priceIls: NURTURE_SINGLE_AREA_PRICE_ILS, days: 1, teamName: 'Быстрая заявка' },
  ai: { priceIls: NURTURE_SINGLE_AREA_PRICE_ILS, days: 3, teamName: 'Готовность к AI-поиску' },
}

export type NurtureSprintArea = 'speed' | 'forms' | 'visibility' | 'security'

/** Sprint area that a single job belongs to (analytics is outside the sprint). */
const OFFER_AREA: Record<Exclude<NurtureOffer, 'analytics'>, NurtureSprintArea> = {
  speed: 'speed',
  leads: 'forms',
  ai: 'visibility',
}

/** The report's sprint for these scales: areas and price (same function as the report). Null without scales. */
export function nurtureSprintOf(pillars: AuditPillars | null): { areas: NurtureSprintArea[]; priceIls: number } | null {
  if (!pillars) return null
  const areas = reportSprintAreas(pillars)
  if (!areas.length) return null
  return { areas, priceIls: reportSprintPriceIls(pillars) }
}

/**
 * What letter 1 puts on the table: the report's sprint and one job as a cheaper start.
 * A sprint area alone is shown only when the sprint has more than that area (`job` null otherwise);
 * analytics is outside the sprint, so it always stays.
 */
export function nurtureLetterOneDeal(
  pillars: AuditPillars | null,
  offer: NurtureOffer,
): { sprint: { areas: NurtureSprintArea[]; priceIls: number } | null; job: NurtureOffer | null } {
  const sprint = nurtureSprintOf(pillars)
  const jobShown = offer === 'analytics' || !sprint || sprint.areas.some((a) => a !== OFFER_AREA[offer])
  return { sprint, job: jobShown ? offer : null }
}

/**
 * Leads enrolled from this moment get the priced offer in letter 1 (decision 2026-12-18: new leads only;
 * AUD-286…295 keep the old letter).
 */
export const NURTURE_PRICED_OFFER_SINCE_MS = Date.UTC(2026, 11, 18, 0, 0)

/** Mobile score from which a speed job shows no visible gain (price list: not offered at ≥ 75). */
const SPEED_OFFER_MAX_PERF = 75

/**
 * One job by the weakest scale: speed → fast home page (unless the site is already fast), path to inquiry →
 * fast inquiry, AI → AI readiness; SEO, security, good shape or no data → analytics for ads.
 */
export function pickNurtureOffer(audit: NurtureAuditData): NurtureOffer {
  const weak = weakestPillar(audit.pillars)
  if (!weak || isGoodShape(audit.pillars)) return 'analytics'
  switch (weak.key) {
    case 'speed': {
      const perf = audit.mobilePerf ?? weak.score
      return perf < SPEED_OFFER_MAX_PERF ? 'speed' : 'analytics'
    }
    case 'leads':
      return 'leads'
    case 'ai':
      return 'ai'
    default:
      return 'analytics'
  }
}

export function formatIls(value: number, locale: NurtureLocale): string {
  const n = String(value).replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'ru' ? ' ' : ',')
  return `₪${n}`
}

/** RU/HE use a decimal comma / plain seconds word; «9.1 s» → «9,1 с». */
function localizeLcp(lcp: string, locale: NurtureLocale): string {
  const m = /([\d.,]+)\s*(m?s)\b/i.exec(lcp)
  if (!m) return lcp
  const ms = m[2]!.toLowerCase() === 'ms'
  const n = Number(m[1]!.replace(',', '.'))
  if (!Number.isFinite(n)) return lcp
  const sec = ms ? n / 1000 : n
  const num = sec.toFixed(1)
  if (locale === 'ru') return `${num.replace('.', ',')} с`
  if (locale === 'he') return `${num} שניות`
  return `${num} s`
}

/* ------------------------------------------------------------------ portfolio lines (letter 1) */

/**
 * Lab scores of our own projects, as published on the case pages (erythro.ai/portfolio/…, 2026-12-06).
 * Not optimization cases — only «numbers our sites hit». Re-check when a case page changes.
 */
type PortfolioLine = { slug: string; name: string; metrics: Record<NurtureLocale, string>; first: NurturePillar[] }

const PORTFOLIO_LINES: PortfolioLine[] = [
  {
    slug: 'rosso-garage',
    name: 'Rosso Garage',
    first: ['speed'],
    metrics: {
      ru: 'скорость 90 на мобильном и 98 на компьютере, SEO 100',
      en: 'speed 90 on mobile and 98 on desktop, SEO 100',
      he: 'מהירות 90 במובייל ו-98 במחשב, SEO 100',
    },
  },
  {
    slug: 'ora-60a',
    name: 'ORA 60A',
    first: ['leads'],
    metrics: {
      ru: 'скорость 96 на мобильном, главный экран за 2,6 с',
      en: 'speed 96 on mobile, main screen in 2.6 s',
      he: 'מהירות 96 במובייל, מסך ראשי תוך 2.6 שניות',
    },
  },
  {
    slug: 'psb-consulting',
    name: 'PSB Consulting',
    first: ['seo', 'security'],
    metrics: {
      ru: 'скорость 93, SEO 100, доступность 97',
      en: 'speed 93, SEO 100, accessibility 97',
      he: 'מהירות 93, SEO 100, נגישות 97',
    },
  },
  {
    slug: 'ember',
    name: 'EMBER',
    first: ['ai'],
    metrics: {
      ru: 'скорость 91, SEO и доступность 100, готов к AI-агентам (2/2)',
      en: 'speed 91, SEO and accessibility 100, AI-agent ready (2/2)',
      he: 'מהירות 91, SEO ונגישות 100, מוכן לסוכני AI (2/2)',
    },
  },
  {
    slug: 'origin-coffee',
    name: 'ORIGIN Coffee',
    first: [],
    metrics: {
      ru: 'скорость 87, SEO и доступность 100, готов к AI-агентам (2/2)',
      en: 'speed 87, SEO and accessibility 100, AI-agent ready (2/2)',
      he: 'מהירות 87, SEO ונגישות 100, מוכן לסוכני AI (2/2)',
    },
  },
]

/** `count` lines (letter 1: two): the one matching the weak scale first, then table order without repeats. */
export function pickPortfolioLines(weak: NurturePillar | null, count = 3): PortfolioLine[] {
  const first = weak ? PORTFOLIO_LINES.find((p) => p.first.includes(weak)) : undefined
  const rest = PORTFOLIO_LINES.filter((p) => p !== first && p.slug !== 'origin-coffee')
  return [...(first ? [first] : []), ...rest].slice(0, count)
}

/* ------------------------------------------------------------------ letter model */

export type MailLink = { href: string; label: string }
export type MailPart = string | MailLink
/** One paragraph; `\n` inside a string part is a line break. */
export type MailPara = MailPart[]

export type NurtureLinks = {
  /** Tracked «review in WhatsApp» link (`/api/mail/go`). */
  wa: string
  report: string | null
  unsubscribe: string
  /** Pro ₪390 checkout (letter 2), null when the promo is over. */
  pro: string | null
  /** `/portfolio/{slug}` in the letter language. */
  caseUrl: (slug: string) => string
  /** Open-tracking pixel. */
  pixel: string | null
}

export type NurtureLetterInput = {
  step: NurtureStep
  locale: NurtureLocale
  orderId: string
  audit: NurtureAuditData
  links: NurtureLinks
  /** Final letter only: opening variant (default «series»). */
  variant?: NurtureFinalVariant
  /** Final letter only: add the white-label partnership paragraph. */
  partner?: boolean
  /** Final letter only: «whatsapp» = text for the team to send by hand (no email links). */
  channel?: NurtureChannel
  /** Letter 1 only: the priced first job (`pickNurtureOffer`); null / absent = the old letter without a price. */
  offer?: NurtureOffer | null
  /** Date in the header of letters 2–3 (default: now). */
  dateMs?: number
}

export type NurtureLetter = {
  subject: string
  fromName: string
  paras: MailPara[]
  footer: MailPara
  text: string
  html: string
}

type Copy = {
  signer: string
  hello: string
  pillarName: Record<NurturePillar, string>
  problem: Record<NurturePillar, (a: NurtureAuditData, weakScore: number) => string>
  firstStep: Record<NurturePillar, string>
  waLabel: string
  reportLabel: string
  footer: (site: string) => string
  unsubscribe: string
  /** Letter 1: findings, SEO, our own numbers, a small first job (analytics + ad pixels). */
  s1: {
    subject: (site: string) => string
    intro: (site: string, score: number | null, weak: string, weakScore: number) => string
    introNoData: (site: string, score: number | null) => string
    good: (site: string, score: number | null) => string
    goodGrowth: (weak: string, weakScore: number, step: string) => string
    /** SEO from the «Visibility in Google» block: customer searches, site in the top 10. */
    seoSearch: (site: string, s: NurtureSearchData) => string
    /** SEO without that block: the SEO scale. */
    seoScore: (score: number) => string
    portfolioIntro: string
    tracking: {
      /** Names of what was not found, in letter order. */
      gapName: Record<TrackingGap, string>
      missing: (site: string, names: string) => string
      allSet: string
      unknown: string
      /** Old letter (no price): how long the analytics job takes. */
      duration: string
    }
    /** «a, b and c». */
    joinList: (items: string[]) => string
    cta: (wa: MailLink) => MailPara
    /** Priced first job (leads enrolled since `NURTURE_PRICED_OFFER_SINCE_MS`). */
    offer: {
      /** Sprint areas as the report lists them under «Что исправим». */
      area: Record<NurtureSprintArea, string>
      /** All fixes from the report: the same price and 3–5 days as the report's sprint block. */
      sprint: (areas: string, price: string) => string
      /** «If you’re not ready for everything at once, start with one thing:» + `what`. */
      startOne: string
      /** What we do (lowercase start, follows `startOne`); analytics uses the `tracking` texts instead. */
      what: Record<Exclude<NurtureOffer, 'analytics'>, string>
      /** «3 days, ₪900.» */
      terms: (days: number, price: string) => string
      /** Payment after the result: before / after measurement, report to the client, then payment. */
      payAfter: string
      /** How the sprint is measured; an area that did not improve is not paid (`areaPrice`). */
      measureSprint: (areaPrice: string) => string
      /** How the single job is measured. */
      measure: Record<NurtureOffer, string>
      cta: (wa: MailLink) => MailPara
    }
    report: (link: MailLink) => MailPara
  }
  /** Letter 2: the full Pro audit with the expanded SEO audit, ₪390 for 72 hours. */
  s2: {
    subject: (site: string) => string
    lines: string[]
    optFree: (wa: MailLink) => MailPara
    optPro: (pro: MailLink) => MailPara
    proLabel: string
    optProClosed: string
  }
  /**
   * Last letter: gift set of ad banners (attached; sent only once they are uploaded) and
   * «we can do it for you». Also the «after talk» letter after «Offer sent» + 7 silent days.
   */
  s3: {
    subject: (site: string) => string
    /** Opening of the series letter (we never talked). */
    last: string
    neverTalked: (site: string) => string
    /** Opening after a conversation: they replied, got our answer and went quiet (7 days). */
    afterTalk: (site: string) => string
    formats: Record<NurtureChannel, string>
    /** Series letter only: fixes, SEO, analytics or a new site — reply with one word. */
    doForYou: string
    /** «Colleague / partner» lead: white-label reports under their brand. */
    partner: string
    contact: (wa: MailLink) => MailPara
    /** WhatsApp version: the client is already in the chat. */
    contactWa: string
    thanks: string
  }
  waText: (site: string, orderId: string) => string
}

function lcpOr(a: NurtureAuditData, locale: NurtureLocale): string | null {
  return a.lcp ? localizeLcp(a.lcp, locale) : null
}

const RU: Copy = {
  signer: MAIL_SIGNER_NAME.ru,
  hello: 'Здравствуйте!',
  pillarName: {
    speed: 'скорость на телефоне',
    leads: 'путь к заявке',
    seo: 'техническое SEO',
    security: 'безопасность и доверие',
    ai: 'готовность к AI-поиску',
  },
  problem: {
    speed: (a, s) => {
      const lcp = lcpOr(a, 'ru')
      const lead = lcp
        ? `На телефоне главный экран грузится ${lcp}.`
        : `Сайт медленно открывается на телефоне (${a.mobilePerf ?? s}/100 по Google PageSpeed).`
      return `${lead} По данным Google, больше половины посетителей с мобильного уходят, если страница не открылась за 3 секунды, — и рекламный бюджет уходит вместе с ними.`
    },
    leads: () =>
      'Путь от первого экрана до отправки заявки сложнее, чем нужно: форма далеко, полей много или нет быстрого канала вроде WhatsApp. Каждый лишний шаг отсекает часть заявок.',
    seo: () =>
      'Поисковики понимают страницы сайта хуже, чем могли бы, — из-за этого он показывается ниже конкурентов.',
    security: () =>
      'Части защитных настроек не хватает, а браузеры и Google это замечают — это бьёт по доверию.',
    ai: () =>
      'ChatGPT, Perplexity и Google AI Overviews плохо понимают, чем вы занимаетесь. Всё больше клиентов спрашивают совет у AI, а не ищут в Google.',
  },
  firstStep: {
    speed: 'Первый шаг, который можно сделать самим: сжать картинки первого экрана и перевести их в WebP.',
    leads: 'Первый шаг: кнопка WhatsApp и короткая форма (имя + телефон) на первом экране.',
    seo: 'Первый шаг: уникальные title и description для 5 главных страниц.',
    security: 'Первый шаг: попросить хостинг или разработчика включить защитные HTTPS-заголовки (HSTS, CSP).',
    ai: 'Первый шаг: страница FAQ с короткими прямыми ответами на вопросы клиентов.',
  },
  waLabel: 'напишите в WhatsApp',
  reportLabel: 'открыть',
  footer: (site) => `Вы получили это письмо, потому что заказали аудит ${site} на erythro.ai.`,
  unsubscribe: 'Отписаться',
  s1: {
    subject: (site) => `${site}: что я бы исправил первым`,
    intro: (site, score, weak, weakScore) =>
      `Это Вадим из Erythro.ai. Наш AI-агент проверил ${site}: общий балл ${score ?? '—'}/100, и сильнее всего проседает ${weak} (${weakScore}/100).`,
    introNoData: (site, score) =>
      `Это Вадим из Erythro.ai. Наш AI-агент проверил ${site}${score != null ? `: общий балл ${score}/100` : ''}.`,
    good: (site, score) =>
      `Это Вадим из Erythro.ai. Наш AI-агент проверил ${site}: ${score ?? '—'}/100 — сайт в хорошем состоянии, это выше большинства сайтов, которые мы проверяем.`,
    goodGrowth: (weak, weakScore, step) =>
      `Самый заметный резерв для роста — ${weak} (${weakScore}/100). ${step}`,
    seoSearch: (site, s) =>
      s.inTop10 === 0
        ? `SEO мы тоже проверяем. ${s.checked === 1 ? 'По запросу, по которому' : `По ${s.checked} запросам, по которым`} вас ищут клиенты, ${site} нет в первой десятке Google — эти клиенты видят конкурентов.`
        : `SEO мы тоже проверяем. По запросам, по которым вас ищут клиенты, ${site} в первой десятке Google — ${s.inTop10} из ${s.checked}.`,
    seoScore: (score) => `SEO мы тоже проверяем: оценка SEO в вашем отчёте — ${score}/100.`,
    portfolioIntro:
      'Для сравнения — наши сайты 2026 года, все с полноэкранной анимацией (замеры Google PageSpeed / Lighthouse):',
    tracking: {
      gapName: {
        ga4: 'Google Analytics',
        metaPixel: 'пиксель Meta (Facebook / Instagram)',
        clickMap: 'карту кликов',
      },
      missing: (site, names) =>
        `Небольшая работа, с которой можно начать: на главной странице ${site} мы не нашли ${names}. Без этих данных рекламу приходится настраивать вслепую. Подключим недостающее и настроим событие «заявка» — и вы увидите, откуда приходят клиенты и что они делают на сайте. По этим данным настраивается реклама.`,
      allSet:
        'Небольшая работа, с которой можно начать: аналитика на сайте уже стоит — проверим, что заявки в ней считаются правильно и передаются в Google Ads и Meta. Если события настроены не так, реклама оптимизируется не на те действия.',
      unknown:
        'Небольшая работа, с которой можно начать: подключим Google Analytics 4, пиксель Meta (Facebook / Instagram) и карту кликов Microsoft Clarity, настроим событие «заявка» — и вы увидите, откуда приходят клиенты и что они делают на сайте. По этим данным настраивается реклама.',
      duration: 'Это 1–2 дня.',
    },
    joinList: (items) =>
      items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} и ${items[items.length - 1]}`,
    cta: (wa) => [
      'Если хотите, напишу короткий разбор вашего отчёта: что исправить первым и сколько это займёт времени. Бесплатно и без обязательств — ответьте «разбор» на это письмо (или «аналитика», если хотите начать с неё) либо ',
      wa,
      '.',
    ],
    offer: {
      area: {
        speed: 'скорость на телефоне',
        forms: 'путь к заявке',
        visibility: 'видимость в Google и AI-поиске',
        security: 'безопасность',
      },
      sprint: (areas, price) =>
        `Все исправления по вашему отчёту — ${areas} — закроем за 3–5 дней. Стоимость — ${price}, та же, что в отчёте.`,
      startOne: 'Если не готовы на всё сразу, можно начать с одного:',
      what: {
        speed: 'ускорим главную страницу на телефоне — сожмём картинки и переведём их в WebP, уберём лишние скрипты и плагины, настроим кэш и шрифты.',
        leads: 'поставим на первый экран кнопку WhatsApp с готовым текстом и короткую форму (имя + телефон), а заявки будут приходить вам на почту или в WhatsApp меньше чем за минуту.',
        ai: 'подготовим сайт к AI-поиску — файл llms.txt, разметка компании и FAQ, блоки с прямыми ответами на вопросы клиентов (до 5 страниц), открытый доступ для AI-ботов.',
      },
      terms: (days, price) => `Срок — ${days} ${days === 1 ? 'рабочий день' : 'рабочих дня'}, цена — ${price}.`,
      payAfter: 'Оплата — только после результата. До начала правок замерим сайт, после работы — тот же замер, и пришлём вам отчёт «до / после». Оплачиваете, когда увидели результат. Нет результата — не платите. Предоплаты нет.',
      measureSprint: (areaPrice) =>
        `Спринт меряем нашим повторным аудитом: каждое направление из списка должно стать лучше, чем до; если какое-то не стало, его часть (${areaPrice}) не оплачиваете.`,
      measure: {
        analytics: 'Аналитику меряем тестовой заявкой: она должна появиться в Google Analytics и в пикселе Meta, а визит — в карте кликов.',
        speed: 'Скорость меряем в Google PageSpeed на телефоне: балл должен вырасти хотя бы на 15 пунктов или загрузка — стать на 30% быстрее.',
        leads: 'Заявку проверяем с телефона: кнопка и форма видны без прокрутки, тестовая заявка приходит к вам меньше чем за минуту.',
        ai: 'AI-готовность меряем нашим повторным аудитом: оценка должна вырасти хотя бы на 15 пунктов. Честно: попадание в ответы ChatGPT не может обещать никто, но без этой основы его точно не будет.',
      },
      cta: (wa) => [
        'Ответьте «начинаем» — бесплатно сделаю замер «до» и пришлю короткое соглашение: что делаем, как меряем результат, срок и цену. Если по замеру увижу, что результата не будет, скажу честно и браться не стану. Хотите сначала разобраться — напишу бесплатный разбор отчёта: ответьте «разбор» или ',
        wa,
        '.',
      ],
    },
    report: (link) => ['Ваш отчёт: ', link],
  },
  s2: {
    subject: (site) => `Находят ли ${site} в Google и в AI-поиске?`,
    lines: [
      'Бесплатный отчёт — это короткая проверка: несколько запросов клиентов, а блок AI-видимости закрыт. А именно здесь решается, кому позвонит клиент: кого Google покажет в первой десятке и кого назовёт AI-ответ, когда человек ищет компанию вроде вашей.',
      'Полный аудит Pro включает развёрнутый SEO-аудит: 15 запросов клиентов на каждом языке сайта, позиции в топ-20 Google, поиск по названию компании, кого советует AI-ответ Google и какие конкуренты стоят выше вас. Плюс 60+ пунктов проверки, обход до 10 страниц воронки, готовность к AI-агентам, план правок и отчёт HTML + PDF.',
      'Два варианта:',
    ],
    optFree: (wa) => [
      '1. Бесплатно: короткий письменный разбор — покажу, где вы теряете заявки, и скажу честно, нужен ли вам Pro. Ответьте «разбор» или ',
      wa,
      '.',
    ],
    optPro: (pro) => ['2. Сразу заказать Pro за ₪390 вместо ₪490 — цена действует 72 часа: ', pro],
    proLabel: 'оформить Pro',
    optProClosed: '2. Или заказать полный аудит Pro — напишите, пришлю ссылку.',
  },
  s3: {
    subject: (site) => `Подарок для ${site}: набор рекламных баннеров`,
    last: 'Это последнее письмо нашей рассылки.',
    neverTalked: (site) =>
      `Жаль, что мы так и не пообщались. На прощание хотим сделать вам небольшой подарок от Erythro.ai — набор рекламных баннеров для ${site}, совершенно бесплатно.`,
    afterTalk: (site) =>
      `Спасибо, что ответили нам по аудиту ${site}. Наше предложение остаётся в силе: если решите к нему вернуться, просто напишите. А пока хотим сделать вам небольшой подарок от Erythro.ai — набор рекламных баннеров для ${site}, совершенно бесплатно.`,
    formats: {
      email: 'Баннеры во вложении, в трёх форматах: 16:9, 1:1 и 9:16 — для рекламы в соцсетях, сторис и на сайтах.',
      whatsapp: 'Баннеры прикрепляю ниже, в трёх форматах: 16:9, 1:1 и 9:16 — для рекламы в соцсетях, сторис и на сайтах.',
    },
    doForYou:
      'Многие после аудита говорят: «понятно, что исправлять, но некому». Можем взять это на себя: правки по отчёту (скорость, формы, безопасность, AI-видимость), SEO — от развёрнутого аудита до правок, установку аналитики и пикселей для рекламы или новый сайт под ключ. Ответьте одним словом — «правки», «SEO», «аналитика» или «новый сайт» — и я пришлю план по шагам со сроками и стоимостью. Оплата — после результата: замерим сайт до и после работ, покажем вам отчёт — и только потом оплата.',
    partner:
      'И ещё одно. Если вы работаете с сайтами клиентов — маркетинг, разработка, обучение, — предлагаем партнёрство: наш AI-агент проверяет сайты ваших клиентов, а отчёты выходят под вашим брендом, с вашим логотипом и контактами. Интересно — ответьте «партнёрство».',
    contact: (wa) => [
      'Если захотите связаться с нами — мы всегда на связи: ответьте на это письмо или напишите в WhatsApp ',
      wa,
      '.',
    ],
    contactWa: 'Если захотите связаться — просто напишите здесь.',
    thanks: 'Спасибо, что проверили сайт у нас.',
  },
  waText: (site, orderId) => `Здравствуйте! Хочу разбор аудита ${site} (${orderId})`,
}

const EN: Copy = {
  signer: MAIL_SIGNER_NAME.en,
  hello: 'Hello,',
  pillarName: {
    speed: 'mobile speed',
    leads: 'the path to an inquiry',
    seo: 'technical SEO',
    security: 'security and trust',
    ai: 'AI search readiness',
  },
  problem: {
    speed: (a, s) => {
      const lcp = lcpOr(a, 'en')
      const lead = lcp
        ? `On a phone, the main screen takes ${lcp} to load.`
        : `The site is slow on phones (${a.mobilePerf ?? s}/100 in Google PageSpeed).`
      return `${lead} According to Google, more than half of mobile visitors leave if a page doesn't load within 3 seconds — and your ad budget leaves with them.`
    },
    leads: () =>
      'The path from the first screen to sending an inquiry is harder than it needs to be: the form is far down, there are too many fields, or there is no quick channel like WhatsApp. Every extra step loses some inquiries.',
    seo: () =>
      'Search engines understand your pages less well than they could, so the site shows up below competitors.',
    security: () =>
      'Some protective settings are missing, and browsers and Google notice — it hurts trust.',
    ai: () =>
      'ChatGPT, Perplexity and Google AI Overviews struggle to understand what you do. More and more customers ask AI for a recommendation instead of searching Google.',
  },
  firstStep: {
    speed: 'A first step you can take yourselves: compress the first-screen images and convert them to WebP.',
    leads: 'First step: a WhatsApp button and a short form (name + phone) on the first screen.',
    seo: 'First step: unique titles and descriptions for your 5 main pages.',
    security: 'First step: ask your host or developer to enable HTTPS security headers (HSTS, CSP).',
    ai: 'First step: an FAQ page with short, direct answers to customer questions.',
  },
  waLabel: 'message me on WhatsApp',
  reportLabel: 'open',
  footer: (site) => `You received this email because you requested an audit of ${site} on erythro.ai.`,
  unsubscribe: 'Unsubscribe',
  s1: {
    subject: (site) => `${site}: what I would fix first`,
    intro: (site, score, weak, weakScore) =>
      `This is Vadym from Erythro.ai. Our AI agent checked ${site}: overall score ${score ?? '—'}/100, and the weakest area is ${weak} (${weakScore}/100).`,
    introNoData: (site, score) =>
      `This is Vadym from Erythro.ai. Our AI agent checked ${site}${score != null ? `: overall score ${score}/100` : ''}.`,
    good: (site, score) =>
      `This is Vadym from Erythro.ai. Our AI agent checked ${site}: ${score ?? '—'}/100 — the site is in good shape, better than most sites we check.`,
    goodGrowth: (weak, weakScore, step) =>
      `The biggest room for growth is ${weak} (${weakScore}/100). ${step}`,
    seoSearch: (site, s) =>
      s.inTop10 === 0
        ? `We check SEO too. For the ${s.checked === 1 ? 'search' : `${s.checked} searches`} your customers use to find a business like yours, ${site} is not on the first page of Google — those customers see your competitors instead.`
        : `We check SEO too. For the searches your customers use, ${site} is on the first page of Google for ${s.inTop10} of ${s.checked}.`,
    seoScore: (score) => `We check SEO too: the SEO score in your report is ${score}/100.`,
    portfolioIntro:
      'For comparison, here are our 2026 sites, all with full-screen animation (Google PageSpeed / Lighthouse):',
    tracking: {
      gapName: {
        ga4: 'Google Analytics',
        metaPixel: 'the Meta pixel (Facebook / Instagram)',
        clickMap: 'a click map',
      },
      missing: (site, names) =>
        `A small job to start with: we didn’t find ${names} on the ${site} home page. Without that data, ads are set up blind. We’ll add what’s missing and set up an “inquiry” event — so you see where your customers come from and what they do on the site. Ad campaigns are tuned on this data.`,
      allSet:
        'A small job to start with: your site already has analytics — we’ll check that inquiries are counted correctly and passed on to Google Ads and Meta. If the events are set up wrong, ads optimise for the wrong actions.',
      unknown:
        'A small job to start with: we’ll add Google Analytics 4, the Meta pixel (Facebook / Instagram) and a Microsoft Clarity click map, and set up an “inquiry” event — so you see where your customers come from and what they do on the site. Ad campaigns are tuned on this data.',
      duration: 'It takes 1–2 days.',
    },
    joinList: (items) =>
      items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`,
    cta: (wa) => [
      'If you like, I’ll write you a short review of your report: what to fix first and how long it takes. Free, no strings attached — just reply “review” to this email (or “analytics” if you’d like to start there), or ',
      wa,
      '.',
    ],
    offer: {
      area: {
        speed: 'mobile speed',
        forms: 'the path to an inquiry',
        visibility: 'visibility in Google and AI search',
        security: 'security',
      },
      sprint: (areas, price) =>
        `We’ll close everything from your report — ${areas} — in 3–5 days. It costs ${price}, the same as in the report.`,
      startOne: 'If you’re not ready for everything at once, we can start with one thing:',
      what: {
        speed: 'we’ll speed up your home page on mobile — compress the images and convert them to WebP, remove unneeded scripts and plugins, and set up caching and fonts.',
        leads: 'we’ll put a WhatsApp button with a ready message and a short form (name + phone) on the first screen, and inquiries will reach your email or WhatsApp in under a minute.',
        ai: 'we’ll get the site ready for AI search — an llms.txt file, company and FAQ markup, blocks with direct answers to customer questions (up to 5 pages), and open access for AI bots.',
      },
      terms: (days, price) => `It takes ${days} working ${days === 1 ? 'day' : 'days'} and costs ${price}.`,
      payAfter: 'You pay only after the result. Before we touch anything, we measure the site; after the work, we measure it the same way and send you a before / after report. You pay once you’ve seen the result. No result — no payment. No prepayment.',
      measureSprint: (areaPrice) =>
        `The sprint is measured by our repeat audit: every area on the list must score better than before; if one doesn’t, you don’t pay for that part (${areaPrice}).`,
      measure: {
        analytics: 'Analytics is measured with a test inquiry: it must show up in Google Analytics and the Meta pixel, and the visit in the click map.',
        speed: 'Speed is measured in Google PageSpeed on mobile: the score must rise by at least 15 points, or the page must load at least 30% faster.',
        leads: 'The inquiry path is checked from a phone: the button and the form are visible without scrolling, and a test inquiry reaches you in under a minute.',
        ai: 'AI readiness is measured by our repeat audit: the score must rise by at least 15 points. To be honest, no one can promise that ChatGPT will cite you, but without this groundwork it won’t.',
      },
      cta: (wa) => [
        'Reply “start” — I’ll take the “before” measurement for free and send you a short agreement: what we do, how we measure the result, timing and price. If the measurement shows the result isn’t achievable, I’ll say so honestly and won’t take the job. If you’d like to look into it first, I’ll write you a free review of your report: reply “review” or ',
        wa,
        '.',
      ],
    },
    report: (link) => ['Your report: ', link],
  },
  s2: {
    subject: (site) => `Do Google and AI search find ${site}?`,
    lines: [
      'The free report is a short check: a few customer searches, and the AI visibility section is locked. Yet this is exactly what decides who a customer calls: who Google shows on the first page and who the AI answer names when someone looks for a business like yours.',
      'The full Pro audit includes an in-depth SEO audit: 15 customer searches in each language of your site, positions in Google’s top 20, searches for your company name, who Google’s AI answer recommends and which competitors rank above you. Plus 60+ checks, a crawl of up to 10 funnel pages, AI-agent readiness, a fix plan and an HTML + PDF report.',
      'Two options:',
    ],
    optFree: (wa) => [
      '1. Free: a short written review — I’ll show you where you lose inquiries and tell you honestly whether you need Pro. Reply “review” or ',
      wa,
      '.',
    ],
    optPro: (pro) => ['2. Order Pro now for ₪390 instead of ₪490 — the price holds for 72 hours: ', pro],
    proLabel: 'order Pro',
    optProClosed: '2. Or order the full Pro audit — reply and I’ll send you a link.',
  },
  s3: {
    subject: (site) => `A gift for ${site}: a set of ad banners`,
    last: 'This is the last email in our series.',
    neverTalked: (site) =>
      `We’re sorry we never got to talk. As a parting gift, we’d like to give you something from Erythro.ai: a set of ad banners for ${site}, completely free.`,
    afterTalk: (site) =>
      `Thank you for getting back to us about the audit of ${site}. Our offer still stands: if you decide to come back to it, just write to us. In the meantime, we’d like to give you a small gift from Erythro.ai: a set of ad banners for ${site}, completely free.`,
    formats: {
      email: 'The banners are attached in three formats — 16:9, 1:1 and 9:16 — for social media ads, stories and websites.',
      whatsapp: 'I’m attaching the banners below in three formats — 16:9, 1:1 and 9:16 — for social media ads, stories and websites.',
    },
    doForYou:
      'After an audit, many people tell us: “I know what to fix, but there is no one to do it.” We can take it on: fixes from your report (speed, forms, security, AI visibility), SEO — from an in-depth audit to the fixes, analytics and ad pixel setup, or a new turnkey site. Reply with one word — “fixes”, “SEO”, “analytics” or “new site” — and I’ll send you a step-by-step plan with timing and cost. You pay after the result: we measure the site before and after the work, show you the report, and only then you pay.',
    partner:
      'One more thing. If you work on your clients’ websites — marketing, development or training — we offer a partnership: our AI agent audits your clients’ sites, and the reports go out under your brand, with your logo and contact details. Interested? Just reply “partnership”.',
    contact: (wa) => [
      'If you’d like to get in touch, we’re always here: just reply to this email or message us on WhatsApp ',
      wa,
      '.',
    ],
    contactWa: 'If you’d like to get in touch, just reply here.',
    thanks: 'Thank you for checking your site with us.',
  },
  waText: (site, orderId) => `Hi! I’d like a review of my audit for ${site} (${orderId})`,
}

/** Hebrew: isolate LTR runs («58/100», «(43/100)») so bidi keeps them in place (U+2066 … U+2069). */
const ltr = (value: string) => `⁦${value}⁩`

const HE: Copy = {
  signer: MAIL_SIGNER_NAME.he,
  hello: 'שלום,',
  pillarName: {
    speed: 'מהירות במובייל',
    leads: 'הדרך לפנייה',
    seo: 'SEO טכני',
    security: 'אבטחה ואמון',
    ai: 'מוכנות לחיפוש AI',
  },
  problem: {
    speed: (a, s) => {
      const lcp = lcpOr(a, 'he')
      const lead = lcp
        ? `בטלפון, המסך הראשי נטען תוך ${lcp}.`
        : `האתר איטי בטלפון (${ltr(`${a.mobilePerf ?? s}/100`)} ב-Google PageSpeed).`
      return `${lead} לפי נתוני Google, יותר ממחצית הגולשים במובייל עוזבים אם הדף לא נטען תוך 3 שניות — ותקציב הפרסום הולך איתם.`
    },
    leads: () =>
      'הדרך מהמסך הראשון ועד שליחת פנייה מסובכת יותר ממה שצריך: הטופס רחוק, יש יותר מדי שדות, או שאין ערוץ מהיר כמו WhatsApp. כל צעד מיותר מאבד חלק מהפניות.',
    seo: () => 'מנועי החיפוש מבינים את דפי האתר פחות טוב ממה שהיו יכולים, ולכן האתר מופיע מתחת למתחרים.',
    security: () => 'חסרות חלק מהגדרות ההגנה, והדפדפנים ו-Google שמים לב לזה — זה פוגע באמון.',
    ai: () =>
      'ChatGPT, Perplexity ו-Google AI Overviews מתקשים להבין במה אתם עוסקים. יותר ויותר לקוחות מבקשים המלצה מ-AI במקום לחפש בגוגל.',
  },
  firstStep: {
    speed: 'צעד ראשון שאפשר לעשות לבד: לדחוס את התמונות במסך הראשון ולהמיר אותן ל-WebP.',
    leads: 'צעד ראשון: כפתור WhatsApp וטופס קצר (שם + טלפון) במסך הראשון.',
    seo: 'צעד ראשון: כותרות ותיאורים (title ו-description) ייחודיים ל-5 הדפים המרכזיים.',
    security: 'צעד ראשון: לבקש מחברת האחסון או מהמפתח להפעיל כותרות אבטחה של HTTPS (HSTS, CSP).',
    ai: 'צעד ראשון: עמוד שאלות נפוצות עם תשובות קצרות וישירות.',
  },
  waLabel: 'כתבו לי ב-WhatsApp',
  reportLabel: 'פתיחה',
  footer: (site) => `קיבלתם את המייל כי הזמנתם ביקורת ל-${site} ב-erythro.ai.`,
  unsubscribe: 'הסרה מרשימת התפוצה',
  s1: {
    subject: (site) => `${site}: מה הייתי מתקן קודם`,
    intro: (site, score, weak, weakScore) =>
      `כאן ודים מ-Erythro.ai. סוכן ה-AI שלנו בדק את ${site}: ציון כולל ${ltr(`${score ?? '—'}/100`)}, והתחום החלש ביותר הוא ${weak} ${ltr(`(${weakScore}/100)`)}.`,
    introNoData: (site, score) =>
      `כאן ודים מ-Erythro.ai. סוכן ה-AI שלנו בדק את ${site}${score != null ? `: ציון כולל ${ltr(`${score}/100`)}` : ''}.`,
    good: (site, score) =>
      `כאן ודים מ-Erythro.ai. סוכן ה-AI שלנו בדק את ${site}: ${ltr(`${score ?? '—'}/100`)} — האתר במצב טוב, טוב יותר מרוב האתרים שאנחנו בודקים.`,
    goodGrowth: (weak, weakScore, step) =>
      `המקום הגדול ביותר לצמיחה הוא ${weak} ${ltr(`(${weakScore}/100)`)}. ${step}`,
    seoSearch: (site, s) =>
      s.inTop10 === 0
        ? `אנחנו בודקים גם SEO. ${s.checked === 1 ? 'בחיפוש שבו' : `ב-${s.checked} חיפושים שבהם`} לקוחות מחפשים עסק כמו שלכם, ${site} לא מופיע בעשירייה הראשונה של גוגל — הלקוחות האלה רואים את המתחרים.`
        : `אנחנו בודקים גם SEO. בחיפושים שבהם לקוחות מחפשים אתכם, ${site} מופיע בעשירייה הראשונה של גוגל ב-${s.inTop10} מתוך ${s.checked}.`,
    seoScore: (score) => `אנחנו בודקים גם SEO: ציון ה-SEO בדוח שלכם הוא ${ltr(`${score}/100`)}.`,
    portfolioIntro:
      'להשוואה — האתרים שלנו מ-2026, כולם עם אנימציה במסך מלא (מדידות Google PageSpeed / Lighthouse):',
    tracking: {
      gapName: {
        ga4: 'Google Analytics',
        metaPixel: 'פיקסל של Meta (פייסבוק / אינסטגרם)',
        clickMap: 'מפת קליקים',
      },
      missing: (site, names) =>
        `עבודה קטנה שאפשר להתחיל ממנה: בעמוד הבית של ${site} לא מצאנו ${names}. בלי הנתונים האלה מגדירים פרסום בעיניים עצומות. נתקין את מה שחסר ונגדיר אירוע "פנייה" — ותראו מאיפה מגיעים הלקוחות ומה הם עושים באתר. לפי הנתונים האלה מכוונים את הקמפיינים.`,
      allSet:
        'עבודה קטנה שאפשר להתחיל ממנה: באתר כבר מותקנת אנליטיקה — נבדוק שהפניות נספרות נכון ומועברות ל-Google Ads ול-Meta. אם האירועים מוגדרים לא נכון, הפרסום עושה אופטימיזציה לפעולות הלא נכונות.',
      unknown:
        'עבודה קטנה שאפשר להתחיל ממנה: נתקין Google Analytics 4, פיקסל של Meta (פייסבוק / אינסטגרם) ומפת קליקים של Microsoft Clarity, ונגדיר אירוע "פנייה" — ותראו מאיפה מגיעים הלקוחות ומה הם עושים באתר. לפי הנתונים האלה מכוונים את הקמפיינים.',
      duration: 'זה לוקח 1–2 ימים.',
    },
    // Hebrew «and» is a prefix: «ו» before a Hebrew word, «ו-» before a Latin one.
    joinList: (items) => {
      if (items.length <= 1) return items[0] ?? ''
      const last = items[items.length - 1]!
      return `${items.slice(0, -1).join(', ')} ${/^[A-Za-z]/.test(last) ? 'ו-' : 'ו'}${last}`
    },
    cta: (wa) => [
      'אם תרצו, אכתוב לכם סקירה קצרה של הדוח: מה לתקן קודם וכמה זמן זה ייקח. בחינם וללא התחייבות — פשוט השיבו "סקירה" למייל הזה (או "אנליטיקה", אם תרצו להתחיל ממנה) או ',
      wa,
      '.',
    ],
    offer: {
      area: {
        speed: 'מהירות במובייל',
        forms: 'הדרך לפנייה',
        visibility: 'נראות בגוגל ובחיפוש AI',
        security: 'אבטחה',
      },
      sprint: (areas, price) =>
        `את כל התיקונים מהדוח שלכם — ${areas} — נסגור תוך ${ltr('3–5')} ימים. העלות — ${ltr(price)}, כמו בדוח.`,
      startOne: 'אם אתם לא מוכנים להכול בבת אחת, אפשר להתחיל מדבר אחד:',
      what: {
        speed: 'נאיץ את עמוד הבית בטלפון — נדחוס את התמונות ונמיר אותן ל-WebP, נסיר סקריפטים ותוספים מיותרים, ונגדיר מטמון (cache) וגופנים.',
        leads: 'נציב במסך הראשון כפתור WhatsApp עם הודעה מוכנה וטופס קצר (שם + טלפון), והפניות יגיעו אליכם למייל או ל-WhatsApp תוך פחות מדקה.',
        ai: 'נכין את האתר לחיפוש AI — קובץ llms.txt, סימון מובנה של החברה ושל השאלות הנפוצות, בלוקים עם תשובות ישירות לשאלות של לקוחות (עד 5 דפים), וגישה פתוחה לבוטים של AI.',
      },
      terms: (days, price) =>
        `${days === 1 ? 'זה לוקח יום עבודה אחד' : days === 2 ? 'זה לוקח יומיים' : `זה לוקח ${days} ימי עבודה`} ועולה ${ltr(price)}.`,
      payAfter: 'משלמים רק אחרי התוצאה. לפני שנוגעים באתר אנחנו מודדים אותו, אחרי העבודה — אותה מדידה, ושולחים לכם דוח "לפני / אחרי". משלמים אחרי שראיתם את התוצאה. אין תוצאה — לא משלמים. בלי תשלום מראש.',
      measureSprint: (areaPrice) =>
        `את הספרינט מודדים בביקורת חוזרת שלנו: כל תחום ברשימה צריך להשתפר לעומת לפני; תחום שלא השתפר — לא משלמים על החלק שלו (${ltr(areaPrice)}).`,
      measure: {
        analytics: 'את האנליטיקה מודדים בפנייה לבדיקה: היא צריכה להופיע ב-Google Analytics ובפיקסל של Meta, והביקור — במפת הקליקים.',
        speed: `את המהירות מודדים ב-Google PageSpeed במובייל: הציון צריך לעלות לפחות ב-15 נקודות, או שהטעינה תהיה מהירה לפחות ב-${ltr('30%')}.`,
        leads: 'את הדרך לפנייה בודקים מהטלפון: הכפתור והטופס נראים בלי גלילה, ופנייה לבדיקה מגיעה אליכם תוך פחות מדקה.',
        ai: 'את המוכנות ל-AI מודדים בביקורת חוזרת שלנו: הציון צריך לעלות לפחות ב-15 נקודות. בכנות: אף אחד לא יכול להבטיח ש-ChatGPT ימליץ עליכם, אבל בלי הבסיס הזה זה לא יקרה.',
      },
      cta: (wa) => [
        'השיבו "מתחילים" — אעשה בחינם את מדידת ה"לפני" ואשלח הסכם קצר: מה עושים, איך מודדים את התוצאה, זמנים ומחיר. אם המדידה תראה שלא תהיה תוצאה, אגיד בכנות ולא אקח את העבודה. רוצים קודם להבין? אכתוב לכם סקירה חינמית של הדוח: השיבו "סקירה" או ',
        wa,
        '.',
      ],
    },
    report: (link) => ['הדוח שלכם: ', link],
  },
  s2: {
    subject: (site) => `גוגל וחיפוש ה-AI מוצאים את ${site}?`,
    lines: [
      'הדוח החינמי הוא בדיקה קצרה: כמה חיפושים של לקוחות, וחלק הנראות ב-AI נעול. ובדיוק כאן נקבע למי הלקוח יתקשר: את מי גוגל יציג בעשירייה הראשונה ועל מי תמליץ תשובת ה-AI, כשמחפשים עסק כמו שלכם.',
      'ביקורת Pro המלאה כוללת ביקורת SEO מורחבת: 15 חיפושים של לקוחות בכל שפה של האתר, מיקומים ב-20 התוצאות הראשונות בגוגל, חיפוש לפי שם החברה, על מי ממליצה תשובת ה-AI של גוגל ואילו מתחרים מדורגים מעליכם. ובנוסף 60+ בדיקות, סריקה של עד 10 דפי משפך, מוכנות לסוכני AI, תוכנית תיקונים ודוח HTML + PDF.',
      'שתי אפשרויות:',
    ],
    optFree: (wa) => [
      '1. בחינם: סקירה קצרה בכתב — אראה איפה אתם מפסידים פניות ואגיד בכנות אם אתם צריכים Pro. השיבו "סקירה" או ',
      wa,
      '.',
    ],
    optPro: (pro) => ['2. להזמין Pro עכשיו ב-₪390 במקום ₪490 — המחיר בתוקף 72 שעות: ', pro],
    proLabel: 'להזמנת Pro',
    optProClosed: '2. או להזמין את ביקורת Pro המלאה — השיבו ואשלח קישור.',
  },
  s3: {
    subject: (site) => `מתנה עבור ${site}: סט באנרים לפרסום`,
    last: 'זה המייל האחרון בסדרה שלנו.',
    neverTalked: (site) =>
      `חבל שלא יצא לנו לדבר. לפרידה נשמח להעניק לכם מתנה קטנה מ-Erythro.ai — סט באנרים לפרסום עבור ${site}, בחינם לגמרי.`,
    afterTalk: (site) =>
      `תודה שחזרתם אלינו לגבי הביקורת של ${site}. ההצעה שלנו עדיין בתוקף: אם תחליטו לחזור אליה, פשוט כתבו לנו. בינתיים נשמח להעניק לכם מתנה קטנה מ-Erythro.ai — סט באנרים לפרסום עבור ${site}, בחינם לגמרי.`,
    formats: {
      email: `הבאנרים מצורפים בשלושה פורמטים — ${ltr('16:9')}, ${ltr('1:1')} ו-${ltr('9:16')} — לפרסום ברשתות החברתיות, בסטוריז ובאתרים.`,
      whatsapp: `מצרף כאן את הבאנרים בשלושה פורמטים — ${ltr('16:9')}, ${ltr('1:1')} ו-${ltr('9:16')} — לפרסום ברשתות החברתיות, בסטוריז ובאתרים.`,
    },
    doForYou:
      'אחרי ביקורת, רבים אומרים לנו: "ברור מה לתקן, אבל אין מי שיעשה את זה". אנחנו יכולים לקחת את זה על עצמנו: תיקונים לפי הדוח (מהירות, טפסים, אבטחה, נראות ב-AI), SEO — מביקורת מורחבת ועד התיקונים, התקנת אנליטיקה ופיקסלים לפרסום, או אתר חדש מקצה לקצה. השיבו במילה אחת — "תיקונים", "SEO", "אנליטיקה" או "אתר חדש" — ואשלח לכם תוכנית שלב אחר שלב, עם לוחות זמנים ומחיר. משלמים אחרי התוצאה: נמדוד את האתר לפני ואחרי העבודה, נראה לכם את הדוח — ורק אז משלמים.',
    partner:
      'ועוד דבר אחד. אם אתם עובדים עם אתרים של לקוחות — שיווק, פיתוח או הדרכה — אנחנו מציעים שותפות: סוכן ה-AI שלנו בודק את האתרים של הלקוחות שלכם, והדוחות יוצאים תחת המותג שלכם, עם הלוגו ופרטי הקשר שלכם. מעניין אתכם? השיבו "שותפות".',
    contact: (wa) => [
      'אם תרצו ליצור קשר — אנחנו תמיד זמינים: פשוט השיבו למייל הזה או כתבו לנו בוואטסאפ ',
      wa,
      '.',
    ],
    contactWa: 'אם תרצו ליצור קשר — פשוט כתבו כאן.',
    thanks: 'תודה שבדקתם את האתר אצלנו.',
  },
  waText: (site, orderId) => `שלום! אשמח לסקירה של הביקורת ל-${site} (${orderId})`,
}

const COPY: Record<NurtureLocale, Copy> = { en: EN, ru: RU, he: HE }

/** Sprint area as letter 1 names it (the agreement repeats the same words). */
export function nurtureAreaName(locale: NurtureLocale, area: NurtureSprintArea): string {
  return COPY[locale].s1.offer.area[area]
}

/** «a, b and c» in the letter's language. */
export function nurtureJoinList(locale: NurtureLocale, items: string[]): string {
  return COPY[locale].s1.joinList(items)
}

export function nurtureFromName(locale: NurtureLocale): string {
  return `${COPY[locale].signer}, Erythro.ai`
}

/** Prefilled WhatsApp text for the tracked review link. */
export function nurtureWhatsAppUrl(locale: NurtureLocale, site: string, orderId: string): string {
  return `https://wa.me/${NURTURE_WHATSAPP_DIGITS}?text=${encodeURIComponent(COPY[locale].waText(site, orderId))}`
}

/* ------------------------------------------------------------------ builder */

/** Signature paragraphs, rendered muted in HTML (see `buildNurtureLetter`). */
const signatureParas = new WeakSet<MailPara>()
/** Designed letters: section heading; numbered option (bold up to the dash, a closing link = the main button). */
const headingParas = new WeakSet<MailPara>()
const optionParas = new WeakSet<MailPara>()

/** Shared company signature (`mailSignature.ts`); WhatsApp via `wa` (tracked in client letters). */
function signaturePara(locale: NurtureLocale, wa: string, social = true): MailPara {
  const para: MailPara = mailSignatureParts(locale, { whatsappHref: wa, social })
  signatureParas.add(para)
  return para
}

function bodyParas(input: NurtureLetterInput, c: Copy): MailPara[] {
  const { audit, links, locale } = input
  const wa: MailLink = { href: links.wa, label: c.waLabel }
  const weak = weakestPillar(audit.pillars)
  const site = audit.site

  switch (input.step) {
    case 1: {
      const paras: MailPara[] = [[c.hello]]
      if (!weak) {
        paras.push([c.s1.introNoData(site, audit.score)])
      } else if (isGoodShape(audit.pillars)) {
        paras.push([c.s1.good(site, audit.score)])
        paras.push([c.s1.goodGrowth(c.pillarName[weak.key], weak.score, c.firstStep[weak.key])])
      } else {
        paras.push([c.s1.intro(site, audit.score, c.pillarName[weak.key], weak.score)])
        paras.push([`${c.problem[weak.key](audit, weak.score)} ${c.firstStep[weak.key]}`])
      }
      // SEO: the «Visibility in Google» numbers, else the SEO scale (not repeated when it is the weak one).
      const seoScore = audit.pillars?.seo
      if (audit.search) {
        paras.push([c.s1.seoSearch(site, audit.search)])
      } else if (seoScore != null && Number.isFinite(seoScore) && weak?.key !== 'seo') {
        paras.push([c.s1.seoScore(seoScore)])
      }
      // Our own numbers (was letter 2): two case lines, the one for the weak scale first.
      const portfolio: MailPart[] = [c.s1.portfolioIntro]
      for (const line of pickPortfolioLines(weak?.key ?? null, 2)) {
        portfolio.push('\n— ', { href: links.caseUrl(line.slug), label: line.name }, `: ${line.metrics[locale]}`)
      }
      paras.push(portfolio)
      // A small first job. Analytics + ad pixels are described by what the audit found on the page.
      const tracking = audit.tracking
      const gaps = tracking ? trackingGaps(tracking) : null
      const analyticsText = !gaps
        ? c.s1.tracking.unknown
        : gaps.length
          ? c.s1.tracking.missing(site, c.s1.joinList(gaps.map((g) => c.s1.tracking.gapName[g])))
          : c.s1.tracking.allSet
      const offer = input.offer
      if (!offer) {
        // Old letter (leads enrolled before the priced offer): no price, free review first.
        paras.push([`${analyticsText} ${c.s1.tracking.duration}`])
        paras.push(c.s1.cta(wa))
      } else {
        // 1) The report's sprint: same areas, price and 3–5 days as the report's «How we fix it» block.
        const deal = nurtureLetterOneDeal(audit.pillars, offer)
        const sprint = deal.sprint
        if (sprint) {
          const areas = c.s1.joinList(sprint.areas.map((a) => c.s1.offer.area[a]))
          paras.push([c.s1.offer.sprint(areas, formatIls(sprint.priceIls, locale))])
        }
        // 2) One job as a cheaper start (`nurtureLetterOneDeal` decides whether it is shown).
        const job = NURTURE_OFFERS[offer]
        const terms = c.s1.offer.terms(job.days, formatIls(job.priceIls, locale))
        const jobShown = deal.job != null
        if (offer === 'analytics') {
          paras.push([`${analyticsText} ${terms}`])
        } else if (jobShown) {
          paras.push([`${sprint ? c.s1.offer.startOne : ''} ${c.s1.offer.what[offer]} ${terms}`.trim()])
        }
        // 3) Payment after the result: before / after measurement, the report, then payment.
        paras.push([c.s1.offer.payAfter])
        const measure: string[] = []
        if (sprint) measure.push(c.s1.offer.measureSprint(formatIls(ENGINEER_HOUR_ILS, locale)))
        if (jobShown) measure.push(c.s1.offer.measure[offer])
        if (measure.length) paras.push([measure.join(' ')])
        paras.push(c.s1.offer.cta(wa))
      }
      paras.push(signaturePara(locale, links.wa, false))
      if (links.report) paras.push(c.s1.report({ href: links.report, label: c.reportLabel }))
      return paras
    }
    case 2: {
      const paras: MailPara[] = [[c.hello], ...c.s2.lines.map((l) => [l])]
      headingParas.add(paras[paras.length - 1]!) // «Two options:»
      const options: MailPara[] = [
        c.s2.optFree(wa),
        links.pro ? c.s2.optPro({ href: links.pro, label: c.s2.proLabel }) : [c.s2.optProClosed],
      ]
      for (const option of options) optionParas.add(option)
      paras.push(...options, signaturePara(locale, links.wa))
      return paras
    }
    case 3:
    default: {
      const channel = input.channel ?? 'email'
      const afterTalk = input.variant === 'after_talk'
      const paras: MailPara[] = [[c.hello]]
      if (afterTalk) {
        paras.push([c.s3.afterTalk(site)])
      } else {
        if (channel === 'email') paras.push([c.s3.last])
        paras.push([c.s3.neverTalked(site)])
      }
      paras.push([c.s3.formats[channel]])
      // Series letter: the «we can do it for you» offer (was letter 4). After a talk they already have our offer.
      if (!afterTalk) paras.push([c.s3.doForYou])
      if (input.partner) paras.push([c.s3.partner])
      if (channel === 'email') {
        const phone = locale === 'he' ? ltr(NURTURE_WHATSAPP_DISPLAY) : NURTURE_WHATSAPP_DISPLAY
        paras.push(c.s3.contact({ href: links.wa, label: phone }))
      } else {
        paras.push([c.s3.contactWa])
      }
      paras.push([c.s3.thanks])
      paras.push(channel === 'email' ? signaturePara(locale, links.wa) : [c.signer])
      return paras
    }
  }
}

function subjectOf(input: NurtureLetterInput, c: Copy): string {
  const site = input.audit.site
  switch (input.step) {
    case 1:
      return c.s1.subject(site)
    case 2:
      return c.s2.subject(site)
    case 3:
    default:
      return c.s3.subject(site)
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function paraText(para: MailPara): string {
  return para.map((part) => (typeof part === 'string' ? part : `${part.label} (${part.href})`)).join('')
}

/** Letter body as plain text without the footer (WhatsApp hand-off to the team). */
export function nurtureLetterPlainBody(letter: Pick<NurtureLetter, 'paras'>): string {
  return letter.paras.map(paraText).join('\n\n')
}

function paraHtml(para: MailPara, linkStyle: string): string {
  return para
    .map((part) =>
      typeof part === 'string'
        ? escapeHtml(part).replace(/\n/g, '<br>')
        : `<a href="${escapeHtml(part.href)}" style="${linkStyle}">${escapeHtml(part.label)}</a>`,
    )
    .join('')
}

/**
 * Bulk-mail marks: `List-Unsubscribe` headers, open pixel, tracked WhatsApp link. Letter 1 goes
 * without them (test since 2026-12-18): Gmail files it under Promotions, while the report letter and
 * the team copy of letter 1, both without these marks, land in the inbox. The visible unsubscribe
 * link stays.
 */
export function nurtureHasBulkMarks(step: NurtureStep): boolean {
  return step !== 1
}

/** Line under the headline of the designed letters (HTML only). */
const DESIGN_SUBTITLE: Record<NurtureLocale, Record<2 | 3, string>> = {
  ru: { 2: 'Кого покажет Google и кого назовёт AI-ответ', 3: 'Три формата для рекламы — бесплатно' },
  en: { 2: 'Who Google shows and who the AI answer names', 3: 'Three ad formats, free of charge' },
  he: { 2: 'את מי גוגל יציג ועל מי תמליץ תשובת ה-AI', 3: 'שלושה פורמטים לפרסום — בחינם' },
}

/** Inbox preview line: the first sentences after the greeting, cut at a word. */
function preheaderOf(paras: MailPara[]): string {
  const text = paras.slice(1, 3).map(paraText).join(' ')
  return text.length <= 140 ? text : `${text.slice(0, 140).replace(/\s+\S*$/, '')}…`
}

/** One paragraph of a designed letter (2–3) as HTML; the wording is the same as in the text part. */
function designedPara(para: MailPara, locale: NurtureLocale, wa: string): string {
  // Social profiles are icons under the card.
  if (signatureParas.has(para)) return mailSignatureHtml(locale, { whatsappHref: wa, social: false })
  if (headingParas.has(para)) return mailDesignHeading(locale, paraText(para).replace(/:$/, ''))
  if (!optionParas.has(para)) return mailDesignPara(locale, paraHtml(para, MAIL_DESIGN_LINK_STYLE))

  const last = para[para.length - 1]
  const button = last && typeof last !== 'string' ? last : null
  let inner = paraHtml(button ? para.slice(0, -1) : para, MAIL_DESIGN_LINK_STYLE).replace(
    /^(.*?) — /,
    '<strong>$1</strong> — ',
  )
  if (!button) return mailDesignPara(locale, inner)
  inner = inner.replace(/:\s*$/, '.')
  const label = button.label.charAt(0).toUpperCase() + button.label.slice(1)
  return `${mailDesignPara(locale, inner)}\n${mailDesignButton(locale, button.href, label)}`
}

/**
 * Letter 1 — plain personal letter: text part + minimal HTML without images and buttons (it has to reach
 * the inbox, see `nurtureHasBulkMarks`). Letters 2–3 — the designed shell (`mailDesign.ts`) with the same
 * text. RTL for Hebrew.
 */
export function buildNurtureLetter(input: NurtureLetterInput): NurtureLetter {
  const c = COPY[input.locale]
  const subject = subjectOf(input, c)
  const paras = bodyParas(input, c)
  // Letter 1 carries the price and Gmail filed it under Promotions: fewer links and no mailing-list
  // wording — no social links in the signature, only the unsubscribe link in the footer.
  const light = input.step === 1
  const unsubscribe: MailLink = { href: input.links.unsubscribe, label: c.unsubscribe }
  const footer: MailPara = light ? [unsubscribe] : [`${c.footer(input.audit.site)} `, unsubscribe]

  const text = [
    ...paras.map((p) => (signatureParas.has(p) ? `${MAIL_SIGNATURE_RULE_TEXT}\n${paraText(p)}` : paraText(p))),
    '--',
    paraText(footer),
  ].join('\n\n')

  if (input.step !== 1) {
    const html = buildDesignedMail({
      locale: input.locale,
      subject,
      preheader: preheaderOf(paras),
      subtitle: DESIGN_SUBTITLE[input.locale][input.step],
      picture: input.step === 2 ? 'search' : 'banners',
      dateMs: input.dateMs ?? Date.now(),
      bodyHtml: paras.map((p) => designedPara(p, input.locale, input.links.wa)).join('\n'),
      footerHtml: paraHtml(footer, MAIL_DESIGN_FOOTER_LINK_STYLE),
      pixelUrl: input.links.pixel,
    })
    return { subject, fromName: nurtureFromName(input.locale), paras, footer, text, html }
  }

  const rtl = input.locale === 'he'
  const dir = rtl ? 'rtl' : 'ltr'
  const align = rtl ? 'right' : 'left'
  const pStyle = `margin:0 0 14px;direction:${dir};text-align:${align};`
  const linkStyle = 'color:#1a56db;text-decoration:underline;'
  // Signature: muted, with a thin rule above it (shared with the team@ letters).
  const htmlBody = paras
    .map((p) =>
      signatureParas.has(p)
        ? mailSignatureHtml(input.locale, { whatsappHref: input.links.wa, social: false })
        : `<p style="${pStyle}">${paraHtml(p, linkStyle)}</p>`,
    )
    .join('\n')
  const pixel = input.links.pixel
    ? `<img src="${escapeHtml(input.links.pixel)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;">`
    : ''
  const html = `<!DOCTYPE html>
<html lang="${input.locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;">
<div dir="${dir}" style="direction:${dir};text-align:${align};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111111;padding:16px;max-width:600px;">
${htmlBody}
<p style="margin:24px 0 0;direction:${dir};text-align:${align};font-size:12px;line-height:1.5;color:#777777;">${paraHtml(footer, 'color:#777777;text-decoration:underline;')}</p>
${pixel}
</div>
</body>
</html>`

  return { subject, fromName: nurtureFromName(input.locale), paras, footer, text, html }
}
