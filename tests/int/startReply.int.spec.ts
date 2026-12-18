import { describe, expect, it } from 'vitest'
import { nurtureLetterOneDeal, pickNurtureOffer } from '@/lib/auditNurtureCopy'
import { applyLeadStatusChange } from '@/lib/leadStatus'
import {
  buildStartAgreement,
  detectReplyIntent,
  isAutoReply,
  startPrecheck,
  stripQuotedReply,
  type StartAgreementInput,
  type StartSpeedMeasure,
} from '@/lib/startReplyCopy'

const PILLARS = { speed: 63, leads: 45, seo: 65, security: 65, ai: 43 }
const NOW_ISO = '2026-12-18T10:00:00.000Z'

const SPEED: StartSpeedMeasure = { at: NOW_ISO, url: 'https://example.co.il/', runs: 5, score: 48, lcpMs: 5240, ttfbMs: 600 }

function input(overrides: Partial<StartAgreementInput> = {}): StartAgreementInput {
  const audit = { site: 'example.co.il', score: 58, pillars: PILLARS, mobilePerf: 63, lcp: '9.1 s' }
  const offer = pickNurtureOffer(audit)
  const deal = nurtureLetterOneDeal(PILLARS, offer)
  return {
    locale: 'ru',
    site: 'example.co.il',
    sprint: deal.sprint,
    job: deal.job,
    offer,
    pillars: PILLARS,
    auditAt: '2026-12-17T08:00:00.000Z',
    tracking: { ga4: true, metaPixel: false, clickMap: false, gtm: false },
    speed: SPEED,
    replySubject: 'Что мешает example.co.il получать заявки',
    nowIso: NOW_ISO,
    ...overrides,
  }
}

describe('detectReplyIntent', () => {
  it('recognises «start» in RU / EN / HE', () => {
    expect(detectReplyIntent('Начинаем!')).toBe('start')
    expect(detectReplyIntent('Добрый день, давайте начнём. Доступ пришлю вечером.')).toBe('start')
    expect(detectReplyIntent("Let's start")).toBe('start')
    expect(detectReplyIntent('Go ahead, thanks')).toBe('start')
    expect(detectReplyIntent('מתחילים')).toBe('start')
    expect(detectReplyIntent('יאללה, נתחיל')).toBe('start')
  })

  it('a bare short «yes» is a start, a long letter with «да» is not', () => {
    expect(detectReplyIntent('Да')).toBe('start')
    expect(detectReplyIntent('כן')).toBe('start')
    expect(detectReplyIntent('ok')).toBe('start')
    expect(
      detectReplyIntent('Да, интересно. А сколько будет стоить, если сделать только мобильную версию и ещё перевести на иврит?'),
    ).toBe('other')
  })

  it('«review» and refusals', () => {
    expect(detectReplyIntent('Разбор')).toBe('review')
    expect(detectReplyIntent('review please')).toBe('review')
    expect(detectReplyIntent('סקירה')).toBe('review')
    expect(detectReplyIntent('Спасибо, пока не надо')).toBe('other')
    expect(detectReplyIntent('Не сейчас, начинаем в следующем месяце')).toBe('other')
    expect(detectReplyIntent('Not now, thanks')).toBe('other')
    expect(detectReplyIntent('לא מעוניין')).toBe('other')
  })

  it('our quoted letter does not make a «start»', () => {
    const gmailRu = [
      'Сколько займёт по времени?',
      '',
      'чт, 18 дек. 2026 г. в 10:00, Erythro.ai <team@erythro.ai>:',
      '> Ответьте «начинаем» — бесплатно сделаю замер «до»',
    ].join('\n')
    expect(detectReplyIntent(gmailRu)).toBe('other')
    const gmailEn = ['Thanks!', '', 'On Thu, Dec 18, 2026 at 10:00 AM Erythro.ai <team@erythro.ai> wrote:', '> Reply “start”'].join('\n')
    expect(detectReplyIntent(gmailEn)).toBe('other')
    const pasted = 'Ответьте «начинаем» — бесплатно сделаю замер «до» (Erythro.ai)'
    expect(detectReplyIntent(pasted)).toBe('other')
  })

  it('strips quote, signature and bidi marks', () => {
    expect(stripQuotedReply('‫מתחילים‬\n-- \nדני')).toBe('מתחילים')
    expect(stripQuotedReply('Начинаем\n\nОтправлено с iPhone')).toBe('Начинаем')
    expect(stripQuotedReply('')).toBe('')
  })
})

describe('isAutoReply', () => {
  it('drops vacation replies', () => {
    expect(isAutoReply({ subject: 'Automatic reply: Что мешает…' })).toBe(true)
    expect(isAutoReply({ subject: 'Re: hi', autoSubmitted: 'auto-replied' })).toBe(true)
    expect(isAutoReply({ subject: 'Re: hi', precedence: 'bulk' })).toBe(true)
    expect(isAutoReply({ subject: 'Re: hi', autoSubmitted: 'no' })).toBe(false)
    expect(isAutoReply({ subject: 'Re: Что мешает example.co.il' })).toBe(false)
  })
})

describe('buildStartAgreement', () => {
  it('sprint: same price as the report, «before» numbers, thresholds, payment after the result', () => {
    const a = buildStartAgreement(input())
    expect(a.subject).toBe('Re: Что мешает example.co.il получать заявки')
    expect(a.text).toContain('все исправления по вашему отчёту')
    expect(a.text).toContain('₪2 400 без НДС — по ₪600 за каждое направление')
    expect(a.text).toContain('3–5 рабочих дней')
    expect(a.text).toContain('медиана 5 замеров): балл 48 из 100, загрузка главного блока (LCP) 5,2 с')
    expect(a.text).toContain('путь к заявке: 45 из 100')
    expect(a.text).toContain('SEO 65 из 100, готовность к AI-поиску 43 из 100')
    expect(a.text).toContain('безопасность: 65 из 100')
    expect(a.text).toContain('по нашему аудиту от 17.12.2026')
    expect(a.text).toContain('Каждое направление должно стать лучше, чем до')
    expect(a.text).toContain('Оплата — после результата')
    expect(a.text).toContain('Предоплаты нет')
    // The job letter 1 offered next to the sprint stays as an alternative.
    expect(a.text).toContain('Если удобнее начать с одной работы — «Готовность к AI-поиску», ₪900 без НДС, 3 рабочих дня')
    expect(a.text).not.toContain('сервер сайта')
    expect(a.scope).toContain('₪2400')
    expect(a.html).toContain('dir="ltr"')
  })

  it('failed PageSpeed: «I’ll send it before we start», never invented numbers', () => {
    const a = buildStartAgreement(input({ speed: { ...SPEED, runs: 1, score: 50, lcpMs: 4000, error: 'PageSpeed HTTP 429' } }))
    expect(a.text).toContain('замер Google PageSpeed (медиана 5 замеров) пришлю до начала работ')
    expect(a.text).not.toContain('балл 50')
  })

  it('slow server: hosting warning', () => {
    const a = buildStartAgreement(input({ speed: { ...SPEED, ttfbMs: 2300 } }))
    expect(a.text).toContain('сервер сайта сейчас отвечает за 2,3 с')
  })

  it('no sprint: the single job with its own threshold and term', () => {
    const a = buildStartAgreement(input({ sprint: null, job: 'analytics', offer: 'analytics', speed: null }))
    expect(a.text).toContain('настроим аналитику для рекламы')
    expect(a.text).toContain('Срок: 2 рабочих дня')
    expect(a.text).toContain('Цена: ₪1 490 без НДС.')
    expect(a.text).toContain('на главной странице есть Google Analytics 4, остального не нашли')
    expect(a.text).toContain('6 из 6')
    expect(a.text).not.toContain('Если удобнее начать')
  })

  it('EN and HE drafts; new subject without the client letter', () => {
    const en = buildStartAgreement(input({ locale: 'en', replySubject: null }))
    expect(en.subject).toBe('Agreement for the work on example.co.il')
    expect(en.text).toContain('₪2,400 excl. VAT — ₪600 per area')
    expect(en.text).toContain('median of 5 runs): score 48 of 100, main content load (LCP) 5.2 s')
    expect(en.text).toContain('You pay after the result')
    const he = buildStartAgreement(input({ locale: 'he', replySubject: 'Re: מה מונע' }))
    expect(he.subject).toBe('Re: מה מונע')
    expect(he.text).toContain('משלמים אחרי התוצאה')
    expect(he.text).toContain('לא כולל מע"מ')
    expect(he.html).toContain('dir="rtl"')
  })
})

describe('startPrecheck', () => {
  const deal = { sprint: null, job: 'speed' as const, offer: 'speed' as const }

  it('fast site: speed job is not taken', () => {
    const notes = startPrecheck({ ...deal, speed: { ...SPEED, score: 82, lcpMs: 2100 }, technologies: [] })
    expect(notes.join(' ')).toContain('по прайсу работу по скорости не берём')
  })

  it('slow server, rigid platform and a failed measurement are flagged', () => {
    expect(startPrecheck({ ...deal, speed: { ...SPEED, ttfbMs: 1900 }, technologies: ['Wix'] }).join(' ')).toMatch(
      /Сервер отвечает за 1\.9 с[\s\S]*Платформа Wix/,
    )
    expect(startPrecheck({ ...deal, speed: { ...SPEED, runs: 0, score: null, lcpMs: null, error: 'timeout' }, technologies: [] })[0]).toContain(
      'Замер PageSpeed не получился (timeout)',
    )
  })

  it('nothing to say for a slow site on a normal host', () => {
    expect(startPrecheck({ ...deal, speed: SPEED, technologies: ['WordPress'] })).toEqual([])
  })
})

describe('lead status «start» set by hand', () => {
  it('stamps startSaidAt once (manual) and stops a running series', () => {
    const now = Date.UTC(2026, 11, 18, 10, 0)
    const out = applyLeadStatusChange(
      { leadStatus: 'start', nurtureStopReason: null },
      { id: 301, leadStatus: 'replied', nurtureStep: 1, nurtureStopReason: null },
      now,
    )
    expect(out.startSaidAt).toBe(new Date(now).toISOString())
    expect(out.startSource).toBe('manual')
    expect(out.nurtureStopReason).toBe('manual')
    expect(out.finalLetterDueAt).toBeNull()

    const again = applyLeadStatusChange(
      { leadStatus: 'start' },
      { id: 301, leadStatus: 'offer_sent', startSaidAt: '2026-12-18T09:00:00.000Z' },
      now,
    )
    expect(again.startSaidAt).toBeUndefined()
  })
})
