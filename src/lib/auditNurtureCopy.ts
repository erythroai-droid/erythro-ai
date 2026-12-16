/**
 * Free audit → follow-up series to a free report review: copy, letter builder, schedule.
 * Pure module (no DB / SMTP) so it can be unit-tested and previewed.
 * Sending, stop rules and cron: `src/lib/auditNurture.ts`.
 * Design: docs/architecture/audit-nurture-funnel.md.
 */
import type { AuditPillars } from '@/lib/revenueLeak'

export type NurtureLocale = 'en' | 'ru' | 'he'
export type NurtureStep = 1 | 2 | 3 | 4 | 5
export type NurturePillar = keyof AuditPillars

/** Version of the opt-out checkbox text in the audit form (consent record on the submission). */
export { MAIL_OPT_OUT_NOTICE_VERSION as NURTURE_NOTICE_VERSION } from '@/lib/mailOptOutCopy'

/** Off until `AUDIT_NURTURE_ENABLED=1` on Vercel Production. */
export function isAuditNurtureEnabled(): boolean {
  const v = process.env.AUDIT_NURTURE_ENABLED?.trim().toLowerCase()
  return v === '1' || v === 'true' || v === 'on'
}

/** Days after the series start (≈ report email) for steps 1…5. */
export const NURTURE_STEP_DAYS: Record<NurtureStep, number> = { 1: 1, 2: 3, 3: 5, 4: 7, 5: 12 }
export const NURTURE_LAST_STEP: NurtureStep = 5
/** Lead status «offer sent»: this many days of silence → the final letter 5 (gift). */
export const NURTURE_SILENCE_DAYS = 7
/** How letter 5 reaches the client: email, or the team sends it by hand in WhatsApp. */
export type NurtureChannel = 'email' | 'whatsapp'
/** Letter 5 opening: the series ran out (never talked) or the client went quiet after our answer. */
export type NurtureFinalVariant = 'series' | 'after_talk'

/** All scales at or above this → «site is in good shape» angle in letter 1. */
export const NURTURE_GOOD_SCORE = 85

export const NURTURE_WHATSAPP_DISPLAY = '+972 50-530-8305'
export const NURTURE_WHATSAPP_DIGITS = '972505308305'

/** Company profiles in the letter signature (same order on every language). */
export const NURTURE_SOCIAL_LINKS: readonly MailLink[] = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/erythro-ai' },
  { label: 'Facebook', href: 'https://www.facebook.com/erythro.ai' },
  { label: 'Instagram', href: 'https://www.instagram.com/erythro.ai/' },
  { label: 'YouTube', href: 'https://www.youtube.com/@ErythroAi' },
]
const NURTURE_SITE_URL: Record<NurtureLocale, string> = {
  en: 'https://erythro.ai',
  ru: 'https://erythro.ai/ru',
  he: 'https://erythro.ai/he',
}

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

/**
 * When a series letter is due: the Israel calendar day `start + N days`, at 09:00–10:59 Israel
 * time (stable minute per lead), never on Saturday (→ Sunday), never earlier than `notBefore`.
 * Friday mornings are fine: the quiet time is Friday 14:00 – Saturday 20:00.
 */
export function computeNurtureDueAt(input: {
  startMs: number
  step: NurtureStep
  seed: number
  notBeforeMs: number
}): number {
  return computeDueAfterDays({ ...input, days: NURTURE_STEP_DAYS[input.step] })
}

/** Final letter 5 after «offer sent»: start + 7 days, same send window as the series. */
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

/* ------------------------------------------------------------------ portfolio lines (letter 2) */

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

/** Three lines: the one matching the weak scale first, then table order without repeats. */
export function pickPortfolioLines(weak: NurturePillar | null): PortfolioLine[] {
  const first = weak ? PORTFOLIO_LINES.find((p) => p.first.includes(weak)) : undefined
  const rest = PORTFOLIO_LINES.filter((p) => p !== first && p.slug !== 'origin-coffee')
  return [...(first ? [first] : []), ...rest].slice(0, 3)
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
  /** Pro ₪390 checkout (letters 3–4), null when the promo is over. */
  pro: string | null
  /** Pro promo end (letter 4 P.S.). */
  proExpiresAtMs: number | null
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
  /** Letter 5 only: opening variant (default «series»). */
  variant?: NurtureFinalVariant
  /** Letter 5 only: add the white-label partnership paragraph. */
  partner?: boolean
  /** Letter 5 only: «whatsapp» = text for the team to send by hand (no email links). */
  channel?: NurtureChannel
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
  /** Signature block under the name: location and what the company does. */
  signature: { location: string; services: string }
  pillarName: Record<NurturePillar, string>
  problem: Record<NurturePillar, (a: NurtureAuditData, weakScore: number) => string>
  firstStep: Record<NurturePillar, string>
  weakLine: (key: NurturePillar, score: number, a: NurtureAuditData) => string
  waLabel: string
  reportLabel: string
  footer: (site: string) => string
  unsubscribe: string
  date: (ms: number) => string
  s1: {
    subject: (site: string) => string
    intro: (site: string, score: number | null, weak: string, weakScore: number) => string
    introNoData: (site: string, score: number | null) => string
    good: (site: string, score: number | null) => string
    goodGrowth: (weak: string, weakScore: number, step: string) => string
    cta: (wa: MailLink) => MailPara
    report: (link: MailLink) => MailPara
  }
  s2: {
    subject: string
    intro: (site: string, weakLine: string | null) => string
    after: string
    cta: (site: string, wa: MailLink) => MailPara
  }
  s3: {
    subject: (site: string) => string
    lines: string[]
    optFree: (wa: MailLink) => MailPara
    optPro: (pro: MailLink) => MailPara
    proLabel: string
    optProClosed: string
  }
  s4: {
    subject: string
    lines: string[]
    cta: (wa: MailLink) => MailPara
    ps: (date: string, pro: MailLink) => MailPara
  }
  /** Last letter: gift set of ad banners (attached; sent only once they are uploaded). */
  s5: {
    subject: (site: string) => string
    /** Opening of the series letter (we never talked). */
    last: string
    neverTalked: (site: string) => string
    /** Opening after a conversation: they replied, got our answer and went quiet (7 days). */
    afterTalk: (site: string) => string
    formats: Record<NurtureChannel, string>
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
  signer: 'Вадим',
  hello: 'Здравствуйте!',
  signature: {
    location: 'Израиль, Эйлат',
    services:
      'Дизайн и брендинг · Motion-дизайн · Высокоскоростные сайты · Видимость в Google и AI-поиске · AI-автоматизация',
  },
  pillarName: {
    speed: 'скорость на телефоне',
    leads: 'путь к заявке',
    seo: 'видимость в Google',
    security: 'безопасность и доверие',
    ai: 'видимость в AI-поиске',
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
  weakLine: (key, score, a) => {
    if (key === 'speed') {
      const lcp = lcpOr(a, 'ru')
      return `скорость на мобильном ${a.mobilePerf ?? score}/100${lcp ? `, главный экран грузится ${lcp}` : ''}`
    }
    const names: Record<NurturePillar, string> = {
      speed: '',
      leads: 'путь к заявке',
      seo: 'видимость в Google',
      security: 'безопасность',
      ai: 'видимость в AI-поиске',
    }
    return `${names[key]} — ${score}/100`
  },
  waLabel: 'напишите в WhatsApp',
  reportLabel: 'открыть',
  footer: (site) => `Вы получили это письмо, потому что заказали аудит ${site} на erythro.ai.`,
  unsubscribe: 'Отписаться',
  date: (ms) => {
    const p = zonedParts(ms)
    return `${String(p.d).padStart(2, '0')}.${String(p.mo).padStart(2, '0')} в ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`
  },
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
    cta: (wa) => [
      'Если хотите, напишу короткий разбор вашего отчёта: что исправить первым и сколько это займёт времени. Бесплатно и без обязательств — просто ответьте «разбор» на это письмо или ',
      wa,
      '.',
    ],
    report: (link) => ['Ваш отчёт: ', link],
  },
  s2: {
    subject: 'Какие показатели у сайтов, которые делаем мы',
    intro: (site, weakLine) =>
      weakLine
        ? `В отчёте у ${site}: ${weakLine}. Для сравнения — наши сайты 2026 года (замеры Google PageSpeed / Lighthouse):`
        : 'Для сравнения с вашим отчётом — наши сайты 2026 года (замеры Google PageSpeed / Lighthouse):',
    after: 'Все они — с полноэкранной анимацией и всё равно в зелёной зоне.',
    cta: (site, wa) => [
      `Можно ли довести ${site} до таких цифр и что для этого нужно — напишу в коротком разборе. Ответьте «разбор» или `,
      wa,
      '.',
    ],
  },
  s3: {
    subject: (site) => `ChatGPT рекомендует ${site}?`,
    lines: [
      'В бесплатном отчёте блок AI-видимости закрыт — а это вопрос, который всё чаще решает, кому позвонит клиент: кого назовёт ChatGPT, когда человек попросит посоветовать компанию вроде вашей.',
      'Полный аудит Pro это проверяет: 60+ пунктов, обход до 10 страниц воронки, AI-видимость и готовность к AI-агентам, план правок, отчёт HTML + PDF.',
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
  s4: {
    subject: 'Сделать это за вас?',
    lines: [
      'Многие после аудита говорят: «понятно, что исправлять, но некому».',
      'Можем взять на себя: правки по вашему отчёту (скорость, формы, SEO, безопасность, AI-видимость) — или, если сайт устарел, новый сайт под ключ.',
    ],
    cta: (wa) => [
      'Ответьте одним словом — «правки» или «новый сайт» — и я пришлю план по шагам со сроками и стоимостью. Или ',
      wa,
      '.',
    ],
    ps: (date, pro) => [`P.S. Цена ₪390 на полный аудит Pro действует до ${date}: `, pro],
  },
  s5: {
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
  signer: 'Vadym',
  hello: 'Hello,',
  signature: {
    location: 'Eilat, Israel',
    services:
      'Design & branding · Motion design · High-speed websites · Google & AI search visibility · AI automation',
  },
  pillarName: {
    speed: 'mobile speed',
    leads: 'the path to an inquiry',
    seo: 'Google visibility',
    security: 'security and trust',
    ai: 'AI search visibility',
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
  weakLine: (key, score, a) => {
    if (key === 'speed') {
      const lcp = lcpOr(a, 'en')
      return `mobile speed ${a.mobilePerf ?? score}/100${lcp ? `, main screen loads in ${lcp}` : ''}`
    }
    const names: Record<NurturePillar, string> = {
      speed: '',
      leads: 'path to an inquiry',
      seo: 'Google visibility',
      security: 'security',
      ai: 'AI search visibility',
    }
    return `${names[key]} ${score}/100`
  },
  waLabel: 'message me on WhatsApp',
  reportLabel: 'open',
  footer: (site) => `You received this email because you requested an audit of ${site} on erythro.ai.`,
  unsubscribe: 'Unsubscribe',
  date: (ms) => {
    const p = zonedParts(ms)
    const month = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short' }).format(new Date(ms))
    return `${month} ${p.d}, ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')} (Israel time)`
  },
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
    cta: (wa) => [
      'If you like, I’ll write you a short review of your report: what to fix first and how long it takes. Free, no strings attached — just reply “review” to this email or ',
      wa,
      '.',
    ],
    report: (link) => ['Your report: ', link],
  },
  s2: {
    subject: 'The numbers our own sites hit',
    intro: (site, weakLine) =>
      weakLine
        ? `In the report, ${site} has ${weakLine}. For comparison, here are our 2026 sites (Google PageSpeed / Lighthouse):`
        : 'To compare with your report, here are our 2026 sites (Google PageSpeed / Lighthouse):',
    after: 'All of them run full-screen animation and still stay in the green.',
    cta: (site, wa) => [
      `Whether ${site} can reach numbers like these, and what it would take — I’ll put it in a short written review. Reply “review” or `,
      wa,
      '.',
    ],
  },
  s3: {
    subject: (site) => `Does ChatGPT recommend ${site}?`,
    lines: [
      'In the free report, the AI visibility section is locked — and it more and more often decides who a customer calls: which company ChatGPT names when someone asks it to recommend a business like yours.',
      'The full Pro audit checks this: 60+ points, a crawl of up to 10 funnel pages, AI visibility and AI-agent readiness, a fix plan, and an HTML + PDF report.',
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
  s4: {
    subject: 'Want us to do it for you?',
    lines: [
      'After an audit, many people tell us: “I know what to fix, but there is no one to do it.”',
      'We can take it on: fixes from your report (speed, forms, SEO, security, AI visibility) — or, if the site is outdated, a new turnkey site.',
    ],
    cta: (wa) => [
      'Reply with one word — “fixes” or “new site” — and I’ll send you a step-by-step plan with timing and cost. Or ',
      wa,
      '.',
    ],
    ps: (date, pro) => [`P.S. The ₪390 price for the full Pro audit holds until ${date}: `, pro],
  },
  s5: {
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
  signer: 'ודים',
  hello: 'שלום,',
  signature: {
    location: 'אילת, ישראל',
    services: 'עיצוב ומיתוג · מושן דיזיין · אתרים מהירים במיוחד · נראות בגוגל ובחיפוש AI · אוטומציה עם AI',
  },
  pillarName: {
    speed: 'מהירות במובייל',
    leads: 'הדרך לפנייה',
    seo: 'נראות בגוגל',
    security: 'אבטחה ואמון',
    ai: 'נראות בחיפוש AI',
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
  weakLine: (key, score, a) => {
    if (key === 'speed') {
      const lcp = lcpOr(a, 'he')
      return `מהירות במובייל ${ltr(`${a.mobilePerf ?? score}/100`)}${lcp ? `, והמסך הראשי נטען תוך ${lcp}` : ''}`
    }
    const names: Record<NurturePillar, string> = {
      speed: '',
      leads: 'הדרך לפנייה',
      seo: 'נראות בגוגל',
      security: 'אבטחה',
      ai: 'נראות בחיפוש AI',
    }
    return `${names[key]} ${ltr(`${score}/100`)}`
  },
  waLabel: 'כתבו לי ב-WhatsApp',
  reportLabel: 'פתיחה',
  footer: (site) => `קיבלתם את המייל כי הזמנתם ביקורת ל-${site} ב-erythro.ai.`,
  unsubscribe: 'הסרה מרשימת התפוצה',
  date: (ms) => {
    const p = zonedParts(ms)
    return `${String(p.d).padStart(2, '0')}.${String(p.mo).padStart(2, '0')} בשעה ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`
  },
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
    cta: (wa) => [
      'אם תרצו, אכתוב לכם סקירה קצרה של הדוח: מה לתקן קודם וכמה זמן זה ייקח. בחינם וללא התחייבות — פשוט השיבו "סקירה" למייל הזה או ',
      wa,
      '.',
    ],
    report: (link) => ['הדוח שלכם: ', link],
  },
  s2: {
    subject: 'אילו מדדים יש לאתרים שאנחנו בונים',
    intro: (site, weakLine) =>
      weakLine
        ? `בדוח, ל-${site} יש ${weakLine}. להשוואה — האתרים שלנו מ-2026 (מדידות Google PageSpeed / Lighthouse):`
        : 'להשוואה עם הדוח שלכם — האתרים שלנו מ-2026 (מדידות Google PageSpeed / Lighthouse):',
    after: 'כולם עם אנימציה במסך מלא, ועדיין באזור הירוק.',
    cta: (site, wa) => [
      `האם אפשר להביא את ${site} למספרים כאלה ומה צריך בשביל זה — אכתוב לכם בסקירה קצרה. השיבו "סקירה" או `,
      wa,
      '.',
    ],
  },
  s3: {
    subject: (site) => `ChatGPT ממליץ על ${site}?`,
    lines: [
      'בדוח החינמי, חלק הנראות ב-AI נעול — וזו שאלה שיותר ויותר מכריעה למי הלקוח יתקשר: איזו חברה ChatGPT ימליץ עליה כשמבקשים ממנו המלצה על עסק כמו שלכם.',
      'ביקורת Pro המלאה בודקת את זה: 60+ בדיקות, סריקה של עד 10 דפי משפך, נראות ב-AI ומוכנות לסוכני AI, תוכנית תיקונים ודוח HTML + PDF.',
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
  s4: {
    subject: 'שנעשה את זה בשבילכם?',
    lines: [
      'אחרי ביקורת, רבים אומרים לנו: "ברור מה לתקן, אבל אין מי שיעשה את זה".',
      'אנחנו יכולים לקחת את זה על עצמנו: תיקונים לפי הדוח (מהירות, טפסים, SEO, אבטחה, נראות ב-AI) — או, אם האתר מיושן, אתר חדש מקצה לקצה.',
    ],
    cta: (wa) => [
      'השיבו במילה אחת — "תיקונים" או "אתר חדש" — ואשלח לכם תוכנית שלב אחר שלב, עם לוחות זמנים ומחיר. או ',
      wa,
      '.',
    ],
    ps: (date, pro) => [`נ.ב. המחיר ₪390 לביקורת Pro המלאה בתוקף עד ${date}: `, pro],
  },
  s5: {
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
/** Plain-text stand-in for the rule above the signature. */
const SIGNATURE_RULE_TEXT = '————————————————'

/**
 * Name, company + location, services, site + WhatsApp, social profiles.
 * WhatsApp goes through `wa` (tracked link in client letters, direct in team copies).
 */
function signaturePara(c: Copy, locale: NurtureLocale, wa: string): MailPara {
  // One link «WhatsApp +972…», isolated as LTR in Hebrew so the number stays next to the label.
  const waLabel = `WhatsApp ${NURTURE_WHATSAPP_DISPLAY}`
  const para: MailPara = [
    `${c.signer}\nErythro.ai — ${c.signature.location}\n${c.signature.services}\n`,
    { href: NURTURE_SITE_URL[locale], label: 'erythro.ai' },
    ' · ',
    { href: wa, label: locale === 'he' ? ltr(waLabel) : waLabel },
    '\n',
  ]
  NURTURE_SOCIAL_LINKS.forEach((link, i) => {
    if (i > 0) para.push(' · ')
    para.push({ ...link })
  })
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
      paras.push(c.s1.cta(wa))
      paras.push(signaturePara(c, locale, links.wa))
      if (links.report) paras.push(c.s1.report({ href: links.report, label: c.reportLabel }))
      return paras
    }
    case 2: {
      const lines = pickPortfolioLines(weak?.key ?? null)
      const paras: MailPara[] = [
        [c.hello],
        [c.s2.intro(site, weak ? c.weakLine(weak.key, weak.score, audit) : null)],
      ]
      const list: MailPart[] = []
      lines.forEach((line, i) => {
        if (i > 0) list.push('\n')
        list.push('— ', { href: links.caseUrl(line.slug), label: line.name }, `: ${line.metrics[locale]}`)
      })
      paras.push(list)
      paras.push([c.s2.after])
      paras.push(c.s2.cta(site, wa))
      paras.push(signaturePara(c, locale, links.wa))
      return paras
    }
    case 3: {
      const paras: MailPara[] = [[c.hello], ...c.s3.lines.map((l) => [l])]
      paras.push(c.s3.optFree(wa))
      paras.push(
        links.pro ? c.s3.optPro({ href: links.pro, label: c.s3.proLabel }) : [c.s3.optProClosed],
      )
      paras.push(signaturePara(c, locale, links.wa))
      return paras
    }
    case 4: {
      const paras: MailPara[] = [[c.hello], ...c.s4.lines.map((l) => [l])]
      paras.push(c.s4.cta(wa))
      paras.push(signaturePara(c, locale, links.wa))
      if (links.pro && links.proExpiresAtMs != null) {
        paras.push(c.s4.ps(c.date(links.proExpiresAtMs), { href: links.pro, label: c.s3.proLabel }))
      }
      return paras
    }
    case 5:
    default: {
      const channel = input.channel ?? 'email'
      const paras: MailPara[] = [[c.hello]]
      if (input.variant === 'after_talk') {
        paras.push([c.s5.afterTalk(site)])
      } else {
        if (channel === 'email') paras.push([c.s5.last])
        paras.push([c.s5.neverTalked(site)])
      }
      paras.push([c.s5.formats[channel]])
      if (input.partner) paras.push([c.s5.partner])
      if (channel === 'email') {
        const phone = locale === 'he' ? ltr(NURTURE_WHATSAPP_DISPLAY) : NURTURE_WHATSAPP_DISPLAY
        paras.push(c.s5.contact({ href: links.wa, label: phone }))
      } else {
        paras.push([c.s5.contactWa])
      }
      paras.push([c.s5.thanks])
      paras.push(channel === 'email' ? signaturePara(c, locale, links.wa) : [c.signer])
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
      return c.s2.subject
    case 3:
      return c.s3.subject(site)
    case 4:
      return c.s4.subject
    case 5:
    default:
      return c.s5.subject(site)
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
 * Plain personal letter: text part + minimal HTML (no images except the 1×1 open pixel,
 * no buttons), RTL for Hebrew.
 */
export function buildNurtureLetter(input: NurtureLetterInput): NurtureLetter {
  const c = COPY[input.locale]
  const subject = subjectOf(input, c)
  const paras = bodyParas(input, c)
  const footer: MailPara = [
    `${c.footer(input.audit.site)} `,
    { href: input.links.unsubscribe, label: c.unsubscribe },
  ]

  const text = [
    ...paras.map((p) => (signatureParas.has(p) ? `${SIGNATURE_RULE_TEXT}\n${paraText(p)}` : paraText(p))),
    '--',
    paraText(footer),
  ].join('\n\n')

  const rtl = input.locale === 'he'
  const dir = rtl ? 'rtl' : 'ltr'
  const align = rtl ? 'right' : 'left'
  const pStyle = `margin:0 0 14px;direction:${dir};text-align:${align};`
  const linkStyle = 'color:#1a56db;text-decoration:underline;'
  // Thin rule above the signature separates it from the letter body.
  const sigStyle = `${pStyle}margin:22px 0 14px;padding-top:14px;border-top:1px solid #dddddd;font-size:13px;color:#555555;`
  const sigLinkStyle = 'color:#555555;text-decoration:underline;'
  const htmlBody = paras
    .map((p) =>
      signatureParas.has(p)
        ? `<p style="${sigStyle}">${paraHtml(p, sigLinkStyle)}</p>`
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
