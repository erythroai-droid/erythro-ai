import { describe, expect, it, vi } from 'vitest'
import {
  buildNurtureLetter,
  computeNurtureDueAt,
  isAuditNurtureEnabled,
  isGoodShape,
  NURTURE_FIRST_LETTER_DELAY_MS,
  NURTURE_STEP_GAP,
  NURTURE_LAST_STEP,
  NURTURE_OFFERS,
  NURTURE_PRICED_OFFER_SINCE_MS,
  nurtureHasBulkMarks,
  nurtureNotBefore,
  nurtureSprintOf,
  pickNurtureOffer,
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
import { reportSprintPriceIls } from '@/lib/revenueLeak'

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

const LINKS: NurtureLetterInput['links'] = {
  wa: 'https://erythro.ai/api/mail/go?t=x',
  report: 'https://erythro.ai/audit/report/301?k=abc',
  unsubscribe: 'https://erythro.ai/unsubscribe?t=u',
  pro: 'https://erythro.ai/order/audit-pro-ads?t=p',
  caseUrl: (slug) => `https://erythro.ai/portfolio/${slug}`,
  pixel: 'https://erythro.ai/api/mail/open?t=o',
}

function letter(step: NurtureStep, locale: 'en' | 'ru' | 'he', overrides: Partial<NurtureLetterInput> = {}) {
  return buildNurtureLetter({
    step,
    locale,
    orderId: 'AUD-301',
    audit: BASE_AUDIT,
    links: LINKS,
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

  it('letter 1: 45 min after the report, at any hour and on any day', () => {
    const start0 = Date.UTC(2026, 11, 1, 0, 0)
    for (let h = 0; h < 14 * 24; h += 5) {
      const startMs = start0 + h * HOUR
      expect(computeNurtureDueAt({ step: 1, startMs, seed: h, nowMs: startMs })).toBe(
        startMs + NURTURE_FIRST_LETTER_DELAY_MS,
      )
    }
    // Late enrollment (cron outage): never earlier than now + 30 min.
    const late = Date.UTC(2026, 11, 8, 12, 0)
    expect(computeNurtureDueAt({ step: 1, startMs: late - 5 * HOUR, seed: 1, nowMs: late })).toBe(late + 30 * 60_000)
  })

  it('letters 2–3: 09:00–11:59 Israel, never Saturday, gaps 8 h / 20 h; whole series within 4 days', () => {
    const start0 = Date.UTC(2026, 11, 1, 0, 0)
    for (let h = 0; h < 14 * 24; h += 3) {
      const startMs = start0 + h * HOUR
      const seed = h * 7
      const l1 = computeNurtureDueAt({ step: 1, startMs, seed, nowMs: startMs })
      const l2 = computeNurtureDueAt({ step: 2, startMs, prevSentMs: l1, seed, nowMs: l1 })
      const l3 = computeNurtureDueAt({ step: 3, startMs, prevSentMs: l2, seed, nowMs: l2 })
      for (const due of [l2, l3]) {
        const p = israel(due)
        expect(p.weekday).not.toBe('Sat')
        expect(p.hour >= 9 && p.hour <= 11).toBe(true)
      }
      expect(l2 - l1).toBeGreaterThanOrEqual(NURTURE_STEP_GAP[2].minGapMs)
      expect(l3 - l2).toBeGreaterThanOrEqual(NURTURE_STEP_GAP[3].minGapMs)
      // Saturday skip can add a day; otherwise ≤ 3 days from the report.
      expect(l3 - startMs).toBeLessThan(4 * 24 * HOUR + 12 * HOUR)
    }
  })

  it('examples: afternoon, late night and Friday reports', () => {
    // Tue 2026-12-08 14:00 Israel (12:00 UTC): letter 1 14:45, letter 2 Wed morning, letter 3 Fri morning.
    const tue = Date.UTC(2026, 11, 8, 12, 0)
    const a1 = computeNurtureDueAt({ step: 1, startMs: tue, seed: 0, nowMs: tue })
    const a2 = computeNurtureDueAt({ step: 2, startMs: tue, prevSentMs: a1, seed: 0, nowMs: a1 })
    const a3 = computeNurtureDueAt({ step: 3, startMs: tue, prevSentMs: a2, seed: 0, nowMs: a2 })
    expect(israel(a1)).toMatchObject({ weekday: 'Tue', hour: 14, minute: 45 })
    expect(israel(a2)).toMatchObject({ weekday: 'Wed', hour: 9, minute: 0 })
    expect(israel(a3)).toMatchObject({ weekday: 'Fri', hour: 9, minute: 0 })

    // Tue 23:30 Israel: letter 1 at 00:15 Wed, letter 2 the same Wed morning (≥ 8 h later).
    const night = Date.UTC(2026, 11, 8, 21, 30)
    const b1 = computeNurtureDueAt({ step: 1, startMs: night, seed: 0, nowMs: night })
    const b2 = computeNurtureDueAt({ step: 2, startMs: night, prevSentMs: b1, seed: 0, nowMs: b1 })
    expect(israel(b1)).toMatchObject({ weekday: 'Wed', hour: 0, minute: 15 })
    expect(israel(b2)).toMatchObject({ weekday: 'Wed', hour: 9 })

    // 02:00 report: the 8 h gap ends at 10:45 inside the window → sent at 10:45, not a day later.
    const early = Date.UTC(2026, 11, 9, 0, 0) // Wed 02:00 Israel
    const c1 = computeNurtureDueAt({ step: 1, startMs: early, seed: 0, nowMs: early })
    const c2 = computeNurtureDueAt({ step: 2, startMs: early, prevSentMs: c1, seed: 0, nowMs: c1 })
    expect(israel(c2)).toMatchObject({ weekday: 'Wed', hour: 10, minute: 45 })

    // Thu 2026-12-10 15:00 Israel: letter 2 Fri morning, letter 3 Sat → Sunday.
    const thu = Date.UTC(2026, 11, 10, 13, 0)
    const d1 = computeNurtureDueAt({ step: 1, startMs: thu, seed: 0, nowMs: thu })
    const d2 = computeNurtureDueAt({ step: 2, startMs: thu, prevSentMs: d1, seed: 0, nowMs: d1 })
    const d3 = computeNurtureDueAt({ step: 3, startMs: thu, prevSentMs: d2, seed: 0, nowMs: d2 })
    expect(israel(d2).weekday).toBe('Fri')
    expect(israel(d3).weekday).toBe('Sun')
  })

  it('old helper still keeps the 20 h gap (final letter after «Offer sent»)', () => {
    const now = Date.UTC(2026, 11, 8, 7, 30)
    expect(nurtureNotBefore(now, now)).toBe(now + 20 * HOUR)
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

  it('series is 3 letters: +45 min, next morning, two days later', () => {
    expect(NURTURE_LAST_STEP).toBe(3)
    expect(NURTURE_FIRST_LETTER_DELAY_MS).toBe(45 * 60_000)
    expect(NURTURE_STEP_GAP[3].dayOffset).toBe(2)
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

  it('priced first job: picked by the weakest scale', () => {
    // BASE_AUDIT: weakest = AI (43).
    expect(pickNurtureOffer(BASE_AUDIT)).toBe('ai')
    const withPillars = (p: Partial<typeof BASE_AUDIT.pillars>, extra: Partial<typeof BASE_AUDIT> = {}) => ({
      ...BASE_AUDIT,
      ...extra,
      pillars: { ...BASE_AUDIT.pillars, ...p },
    })
    expect(pickNurtureOffer(withPillars({ speed: 20 }, { mobilePerf: 35 }))).toBe('speed')
    // Already fast on mobile (≥ 75) → speed job not offered.
    expect(pickNurtureOffer(withPillars({ speed: 20 }, { mobilePerf: 80 }))).toBe('analytics')
    expect(pickNurtureOffer(withPillars({ leads: 10 }))).toBe('leads')
    expect(pickNurtureOffer(withPillars({ seo: 10 }))).toBe('analytics')
    expect(pickNurtureOffer(withPillars({ security: 10 }))).toBe('analytics')
    expect(pickNurtureOffer({ ...BASE_AUDIT, pillars: { speed: 90, leads: 88, seo: 95, security: 100, ai: 85 } })).toBe('analytics')
    expect(pickNurtureOffer({ ...BASE_AUDIT, pillars: null })).toBe('analytics')
    expect(NURTURE_OFFERS.leads).toMatchObject({ priceIls: 900, days: 1 })
    expect(NURTURE_PRICED_OFFER_SINCE_MS).toBe(Date.UTC(2026, 11, 18))
  })

  it('letter 1 sprint = the report sprint (same function, same price)', () => {
    // All four areas leak → 4 × ₪600, as the report's «How we fix it» block.
    expect(nurtureSprintOf(BASE_AUDIT.pillars)).toEqual({
      areas: ['speed', 'forms', 'visibility', 'security'],
      priceIls: reportSprintPriceIls(BASE_AUDIT.pillars),
    })
    expect(reportSprintPriceIls(BASE_AUDIT.pillars)).toBe(2400)
    expect(nurtureSprintOf(null)).toBeNull()
  })

  it('letter 1 with the priced offer: sprint, one job as a start, payment after the result', () => {
    const ru = letter(1, 'ru', { offer: 'ai' }).text
    expect(ru).toContain(
      'Все исправления по вашему отчёту — скорость на телефоне, путь к заявке, видимость в Google и AI-поиске и безопасность — закроем за 3–5 дней. Стоимость — ₪2 400, та же, что в отчёте.',
    )
    expect(ru).toContain('Если не готовы на всё сразу, можно начать с одного: подготовим сайт к AI-поиску')
    expect(ru).toContain('Срок — 3 рабочих дня, цена — ₪900.')
    expect(ru).toContain('Оплата — только после результата. До начала правок замерим сайт, после работы — тот же замер, и пришлём вам отчёт «до / после».')
    expect(ru).toContain('его часть (₪600) не оплачиваете')
    expect(ru).toContain('хотя бы на 15 пунктов')
    expect(ru).toContain('Ответьте «начинаем» — бесплатно сделаю замер «до»')
    expect(ru).toContain('ответьте «разбор»')
    expect(ru).not.toContain('«аналитика»')
    // Analytics (outside the sprint) keeps the «what we did not find» text, then the price.
    const tracking = { ga4: true, metaPixel: false, clickMap: false, gtm: false }
    const an = letter(1, 'ru', { offer: 'analytics', audit: { ...BASE_AUDIT, tracking } }).text
    expect(an).toContain('мы не нашли пиксель Meta (Facebook / Instagram) и карту кликов')
    expect(an).toContain('Срок — 2 рабочих дня, цена — ₪1 490.')
    expect(an).toContain('Аналитику меряем тестовой заявкой')
    expect(an).not.toContain('Это 1–2 дня')
    expect(letter(1, 'ru', { offer: 'leads' }).text).toContain('Срок — 1 рабочий день, цена — ₪900.')
    // Sprint with only the job's own area → no separate job, just the sprint.
    const onlySpeed = { audit: { ...BASE_AUDIT, pillars: { speed: 20, leads: 100, seo: 100, security: 100, ai: 100 } } }
    const one = letter(1, 'ru', { offer: 'speed', ...onlySpeed }).text
    expect(one).toContain('Все исправления по вашему отчёту — скорость на телефоне — закроем за 3–5 дней. Стоимость — ₪600')
    expect(one).not.toContain('начать с одного')
    expect(one).not.toContain('PageSpeed на телефоне')
    const en = letter(1, 'en', { offer: 'speed' }).text
    expect(en).toContain('It costs ₪2,400, the same as in the report.')
    expect(en).toContain('It takes 3 working days and costs ₪900.')
    expect(en).toContain('You pay only after the result.')
    expect(en).toContain('Reply “start”')
    expect(en).toContain('at least 30% faster')
    const he = letter(1, 'he', { offer: 'analytics' }).text
    expect(he).toContain('2,400')
    expect(he).toContain('זה לוקח יומיים ועולה')
    expect(he).toContain('1,490')
    expect(he).toContain('משלמים רק אחרי התוצאה')
    expect(he).toContain('השיבו "מתחילים"')
    // Letter 3: «we do it for you» says payment after the result.
    expect(letter(3, 'ru').text).toContain('Оплата — после результата: замерим сайт до и после работ')
    // No offer → the old letter: duration, no price.
    const old = letter(1, 'ru', { audit: { ...BASE_AUDIT, tracking } }).text
    expect(old).toContain('Это 1–2 дня.')
    expect(old).not.toContain('₪')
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

  it('letter 1: no social links and no «why you got this» line, unsubscribe stays; letters 2–3 keep both', () => {
    const reason = { ru: 'Вы получили это письмо', en: 'You received this email', he: 'קיבלתם את המייל' }
    for (const locale of ['ru', 'en', 'he'] as const) {
      for (const offer of [undefined, 'analytics'] as const) {
        const l = letter(1, locale, { offer })
        for (const body of [l.text, l.html]) {
          expect(body).not.toMatch(/linkedin|facebook\.com|instagram\.com|youtube/i)
          expect(body).not.toContain(reason[locale])
          expect(body).toContain('https://erythro.ai/unsubscribe?t=u')
          expect(body).toContain('WhatsApp +972 50-530-8305')
        }
      }
      for (const step of [2, 3] as const) {
        const l = letter(step, locale)
        expect(l.html).toContain('linkedin.com/company/erythro-ai')
        expect(l.text).toContain(reason[locale])
      }
    }
  })

  it('letter 1 goes without bulk-mail marks, letters 2–3 keep them', () => {
    expect(([1, 2, 3] as NurtureStep[]).map(nurtureHasBulkMarks)).toEqual([false, true, true])
    const wa = 'https://wa.me/972500000000?text=x'
    for (const locale of ['ru', 'en', 'he'] as const) {
      const l = letter(1, locale, { links: { ...LINKS, wa, pixel: null }, offer: 'analytics' })
      expect(l.html + l.text).not.toContain('/api/mail/')
      expect(l.html).not.toContain('<img')
      expect(l.html).toContain(wa)
      expect(l.text).toContain('https://erythro.ai/unsubscribe?t=u')
    }
  })

  it('letters 2–3 are designed: pictures, social icons, one button in letter 2; letter 1 stays plain', () => {
    const dateMs = Date.UTC(2026, 11, 19, 10)
    for (const locale of ['ru', 'en', 'he'] as const) {
      for (const step of [2, 3] as const) {
        const { html } = letter(step, locale, { dateMs })
        expect(html).toContain(`/images/mail/${step === 2 ? 'search' : 'banners'}.png`)
        expect(html).toContain('/images/mail/linkedin.png')
        expect(html).toContain('2026')
        expect(html).toContain(`<html lang="${locale}" dir="${locale === 'he' ? 'rtl' : 'ltr'}">`)
        expect(html).toContain('https://erythro.ai/unsubscribe?t=u')
        expect(html.match(/bgcolor="#e52421"/g)?.length ?? 0).toBe(step === 2 ? 1 : 0)
      }
      expect(letter(1, locale).html).not.toContain('/images/mail/')
    }
    expect(letter(2, 'ru').html).toContain('>Оформить Pro</a>')
    expect(letter(2, 'ru').text).toContain('цена действует 72 часа: оформить Pro (')
  })

  it('letter 1: one checked search is worded in the singular', () => {
    const audit = { ...BASE_AUDIT, search: { checked: 1, inTop10: 0 } }
    expect(letter(1, 'ru', { audit }).text).toContain('По запросу, по которому вас ищут клиенты')
    expect(letter(1, 'en', { audit }).text).toContain('For the search your customers use')
  })

  it('footer has the reason and unsubscribe link; HTML is RTL for Hebrew', () => {
    const he = letter(1, 'he')
    expect(he.html).toContain('dir="rtl"')
    expect(he.html).toContain('https://erythro.ai/unsubscribe?t=u')
    expect(letter(2, 'en').text).toContain('because you requested an audit of example.co.il')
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
