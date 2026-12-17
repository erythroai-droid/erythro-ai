import { describe, expect, it, vi } from 'vitest'
import {
  buildNurtureLetter,
  computeNurtureDueAt,
  isAuditNurtureEnabled,
  isGoodShape,
  NURTURE_STEP_DAYS,
  NURTURE_LAST_STEP,
  nurtureNotBefore,
  nurtureSearchFromSummary,
  nurtureTrackingFromTechnologies,
  pickPortfolioLines,
  weakestPillar,
  type NurtureLetterInput,
  type NurtureStep,
} from '@/lib/auditNurtureCopy'
import {
  isLikelyScannerClick,
  signMailClickToken,
  verifyMailClickToken,
} from '@/lib/mailClickTrack'
import { verifyMailOpenToken, signMailOpenToken } from '@/lib/mailOpenTrack'

const HOUR = 60 * 60 * 1000

/** Israel wall-clock parts of a UTC instant. */
function israel(ms: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jerusalem',
    hourCycle: 'h23',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return { weekday: get('weekday'), hour: Number(get('hour')) % 24, minute: Number(get('minute')) }
}

const BASE_AUDIT = {
  site: 'example.co.il',
  score: 58,
  pillars: { speed: 63, leads: 45, seo: 65, security: 65, ai: 43 },
  mobilePerf: 63,
  lcp: '9.1 s',
}

function letter(step: NurtureStep, locale: 'en' | 'ru' | 'he', overrides: Partial<NurtureLetterInput> = {}) {
  return buildNurtureLetter({
    step,
    locale,
    orderId: 'AUD-301',
    audit: BASE_AUDIT,
    links: {
      wa: 'https://erythro.ai/api/mail/go?t=x',
      report: 'https://erythro.ai/audit/report/301?k=abc',
      unsubscribe: 'https://erythro.ai/unsubscribe?t=u',
      pro: 'https://erythro.ai/order/audit-pro-ads?t=p',
      caseUrl: (slug) => `https://erythro.ai/portfolio/${slug}`,
      pixel: 'https://erythro.ai/api/mail/open?t=o',
    },
    ...overrides,
  })
}

describe('auditNurture schedule', () => {
  it('flag is off unless AUDIT_NURTURE_ENABLED is set', () => {
    vi.stubEnv('AUDIT_NURTURE_ENABLED', '')
    expect(isAuditNurtureEnabled()).toBe(false)
    vi.stubEnv('AUDIT_NURTURE_ENABLED', '1')
    expect(isAuditNurtureEnabled()).toBe(true)
    vi.unstubAllEnvs()
  })

  it('lands in the 09:00–10:59 Israel window, never on Saturday', () => {
    // Every start hour over two weeks × every step.
    const start0 = Date.UTC(2026, 11, 1, 0, 0)
    for (let h = 0; h < 14 * 24; h += 5) {
      const startMs = start0 + h * HOUR
      for (const step of [1, 2, 3] as NurtureStep[]) {
        const due = computeNurtureDueAt({ startMs, step, seed: h * 7, notBeforeMs: startMs })
        const p = israel(due)
        expect(p.weekday).not.toBe('Sat')
        expect(p.hour === 9 || p.hour === 10).toBe(true)
        expect(due).toBeGreaterThan(startMs)
        // Never later than the planned day + 2 (Saturday skip only).
        expect(due - startMs).toBeLessThan((NURTURE_STEP_DAYS[step] + 2) * 24 * HOUR)
      }
    }
  })

  it('Friday start: step 1 would fall on Saturday → moved to Sunday', () => {
    // Fri 2026-12-04 12:00 Israel (10:00 UTC) + 1 day = Saturday → Sunday.
    const due = computeNurtureDueAt({
      startMs: Date.UTC(2026, 11, 4, 10, 0),
      step: 1,
      seed: 0,
      notBeforeMs: Date.UTC(2026, 11, 4, 10, 30),
    })
    expect(israel(due).weekday).toBe('Sun')
  })

  it('respects notBefore and the 20h gap after the last letter', () => {
    const now = Date.UTC(2026, 11, 8, 7, 30) // Tue 09:30 Israel
    const notBefore = nurtureNotBefore(now, now)
    expect(notBefore).toBe(now + 20 * HOUR)
    const due = computeNurtureDueAt({ startMs: now - 3 * 24 * HOUR, step: 2, seed: 5, notBeforeMs: notBefore })
    expect(due).toBeGreaterThanOrEqual(notBefore)
  })
})

describe('auditNurture copy', () => {
  it('weakest scale with business tie-break; good shape at ≥ 85', () => {
    expect(weakestPillar(BASE_AUDIT.pillars)).toEqual({ key: 'ai', score: 43 })
    expect(weakestPillar({ speed: 50, leads: 50, seo: 90, security: 90, ai: 50 })?.key).toBe('speed')
    expect(isGoodShape({ speed: 90, leads: 88, seo: 95, security: 100, ai: 85 })).toBe(true)
    expect(isGoodShape(BASE_AUDIT.pillars)).toBe(false)
    expect(weakestPillar(null)).toBeNull()
  })

  it('portfolio lines: weak scale first, no repeats; letter 1 takes two', () => {
    expect(pickPortfolioLines('speed').map((l) => l.slug)).toEqual(['rosso-garage', 'ora-60a', 'psb-consulting'])
    expect(pickPortfolioLines('ai').map((l) => l.slug)).toEqual(['ember', 'rosso-garage', 'ora-60a'])
    expect(pickPortfolioLines(null)).toHaveLength(3)
    expect(pickPortfolioLines('speed', 2).map((l) => l.slug)).toEqual(['rosso-garage', 'ora-60a'])
  })

  it('series is 3 letters over 7 days', () => {
    expect(NURTURE_LAST_STEP).toBe(3)
    expect(NURTURE_STEP_DAYS).toEqual({ 1: 1, 2: 3, 3: 7 })
  })

  it('no client name; signer and From follow the letter language', () => {
    for (const step of [1, 2, 3] as NurtureStep[]) {
      expect(letter(step, 'ru').text).toContain('Здравствуйте!')
      expect(letter(step, 'ru').text).toContain('Вадим')
      expect(letter(step, 'en').text).toContain('Vadym')
      expect(letter(step, 'he').text).toContain('ודים')
      expect(letter(step, 'ru').text).not.toMatch(/\{name\}|undefined|null/)
    }
    expect(letter(1, 'ru').fromName).toBe('Вадим, Erythro.ai')
    expect(letter(1, 'en').fromName).toBe('Vadym, Erythro.ai')
    expect(letter(1, 'he').fromName).toBe('ודים, Erythro.ai')
  })

  it('letter 1 names the weakest scale with the client numbers', () => {
    const l = letter(1, 'ru')
    expect(l.subject).toBe('example.co.il: что я бы исправил первым')
    expect(l.text).toContain('готовность к AI-поиску (43/100)')
    expect(l.text).toContain('58/100')
    const speed = letter(1, 'ru', { audit: { ...BASE_AUDIT, pillars: { ...BASE_AUDIT.pillars, speed: 20 } } })
    expect(speed.text).toContain('9,1 с')
  })

  it('letter 1 has SEO, our numbers and the analytics offer by what the audit found', () => {
    const l = letter(1, 'ru', { audit: { ...BASE_AUDIT, search: { checked: 3, inTop10: 0 }, tracking: { ga4: true, metaPixel: false, clickMap: false, gtm: false } } })
    expect(l.text).toContain('SEO мы тоже проверяем')
    expect(l.text).toContain('По 3 запросам')
    expect(l.text).toContain('Rosso Garage')
    expect(l.text).toContain('мы не нашли пиксель Meta (Facebook / Instagram) и карту кликов')
    expect(l.text).not.toContain('не нашли Google Analytics')
    expect(l.text).toContain('«аналитика»')
    // In the top 10 for some searches; SEO scale when the block did not run.
    expect(letter(1, 'en', { audit: { ...BASE_AUDIT, search: { checked: 3, inTop10: 2 } } }).text).toContain('for 2 of 3')
    expect(letter(1, 'ru').text).toContain('оценка SEO в вашем отчёте — 65/100')
    // Everything installed → check the events; unknown → the generic offer.
    const allSet = { audit: { ...BASE_AUDIT, tracking: { ga4: true, metaPixel: true, clickMap: true, gtm: false } } }
    expect(letter(1, 'ru', allSet).text).toContain('аналитика на сайте уже стоит')
    expect(letter(1, 'ru').text).toContain('подключим Google Analytics 4')
    // GTM on the page: GA4 may sit inside it, so it is not called missing.
    const gtm = { audit: { ...BASE_AUDIT, tracking: { ga4: false, metaPixel: false, clickMap: true, gtm: true } } }
    expect(letter(1, 'en', gtm).text).toContain('we didn’t find the Meta pixel (Facebook / Instagram) on')
    expect(letter(1, 'he', gtm).text).toContain('לא מצאנו פיקסל של Meta')
  })

  it('audit summary → search and tracking data', () => {
    expect(
      nurtureSearchFromSummary({
        status: 'OK',
        queries: [
          { query: 'a', position: 4 },
          { query: 'b', position: null },
          { query: 'c', position: 14 },
          { query: 'brand', brand: true, position: 1 },
        ],
      }),
    ).toEqual({ checked: 3, inTop10: 1 })
    expect(nurtureSearchFromSummary({ status: 'SKIPPED', queries: [] })).toBeNull()
    expect(nurtureSearchFromSummary(null)).toBeNull()
    expect(nurtureTrackingFromTechnologies(['WordPress', 'Google Tag Manager', 'Hotjar'])).toEqual({
      ga4: false,
      metaPixel: false,
      clickMap: true,
      gtm: true,
    })
    expect(nurtureTrackingFromTechnologies(undefined)).toBeNull()
  })

  it('no fix / development prices in any letter; Pro price only in letter 2', () => {
    for (const step of [1, 3] as NurtureStep[]) {
      for (const loc of ['en', 'ru', 'he'] as const) {
        expect(letter(step, loc).text).not.toContain('₪')
      }
    }
    expect(letter(2, 'en').text).toContain('₪390')
    expect(letter(2, 'ru').text).toContain('развёрнутый SEO-аудит')
    // Promo over → no checkout link.
    const closed = {
      links: { wa: 'w', report: null, unsubscribe: 'u', pro: null, caseUrl: (s: string) => s, pixel: null },
    }
    expect(letter(2, 'en', closed).text).not.toContain('order/audit-pro-ads')
  })

  it('last letter: gift + «do it for you»; after a talk only the gift', () => {
    const last = letter(3, 'ru')
    expect(last.subject).toBe('Подарок для example.co.il: набор рекламных баннеров')
    expect(last.text).toContain('Это последнее письмо')
    expect(last.text).toContain('«правки», «SEO», «аналитика» или «новый сайт»')
    const after = letter(3, 'ru', { variant: 'after_talk' })
    expect(after.text).toContain('Наше предложение остаётся в силе')
    expect(after.text).not.toContain('«новый сайт»')
  })

  it('footer has the reason and unsubscribe link; HTML is RTL for Hebrew', () => {
    const he = letter(1, 'he')
    expect(he.html).toContain('dir="rtl"')
    expect(he.html).toContain('https://erythro.ai/unsubscribe?t=u')
    expect(letter(1, 'en').text).toContain('because you requested an audit of example.co.il')
    expect(letter(1, 'en').html).not.toContain('<script')
  })
})

describe('mail click token', () => {
  it('round-trips and rejects tampering', () => {
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret-nurture')
    const t = signMailClickToken(301, 2, 'wa')
    expect(verifyMailClickToken(t)).toEqual({ submissionId: 301, step: 2, target: 'wa' })
    expect(verifyMailClickToken(t.replace('301.', '302.'))).toBeNull()
    expect(verifyMailClickToken('301.9.wa.x')).toBeNull()
    expect(verifyMailOpenToken(signMailOpenToken(301, 'nurture_3'))).toEqual({ submissionId: 301, kind: 'nurture_3' })
    vi.unstubAllEnvs()
  })

  it('scanner clicks: no UA, bot UA, or within 2 minutes of sending', () => {
    const now = Date.UTC(2026, 11, 8, 8, 0)
    const browser = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'
    expect(isLikelyScannerClick({ userAgent: '', sentAtMs: null, nowMs: now })).toBe(true)
    expect(isLikelyScannerClick({ userAgent: 'Mozilla/5.0 SafeLinks', sentAtMs: null, nowMs: now })).toBe(true)
    expect(isLikelyScannerClick({ userAgent: browser, sentAtMs: now - 30_000, nowMs: now })).toBe(true)
    expect(isLikelyScannerClick({ userAgent: browser, sentAtMs: now - HOUR, nowMs: now })).toBe(false)
  })
})
