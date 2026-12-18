/**
 * «Start» answer to letter 1 (docs/architecture/audit-nurture-funnel.md §16): what the client meant,
 * and the short agreement the team checks and sends (price list rules —
 * docs/reports/quick-wins-pricing-2026-12.md). Pure module: no DB / IMAP / SMTP.
 */
import {
  formatIls,
  NURTURE_OFFERS,
  nurtureAreaName,
  nurtureJoinList,
  type NurtureLocale,
  type NurtureOffer,
  type NurtureSprintArea,
  type NurtureTrackingData,
} from '@/lib/auditNurtureCopy'
import { mailSignatureHtml, mailSignatureText } from '@/lib/mailSignature'
import { ENGINEER_HOUR_ILS, type AuditPillars } from '@/lib/revenueLeak'

/* ------------------------------------------------------------------ intent */

export type ReplyIntent = 'start' | 'review' | 'other'

const BIDI_MARKS = /[‎‏‪-‮⁦-⁩]/g

/** A line that opens the quoted letter or the client's own signature: everything from it on is cut. */
const CUT_LINE: RegExp[] = [
  /^>/,
  /^-{2,}\s*(original message|forwarded message|исходное сообщение|пересылаемое сообщение)/i,
  /^-- ?$/,
  /^_{5,}$/,
  /^(from|sent|от|отправлено|von|מאת|נשלח):\s/i,
  /^on .{6,}(wrote|\d{4}|am|pm)/i,
  /(wrote|написал|написала|пишет|כתב|כתבה):\s*$/i,
  // Gmail RU / HE header «чт, 18 дек. 2026 г. в 10:00, Erythro.ai <team@…>:»
  /[<@].*:\s*$/,
  /^(sent from my|отправлено с|נשלח מה)/i,
]

/** Client's own words: quoted letter, signature and lines quoting our letter removed. */
export function stripQuotedReply(raw: string): string {
  const out: string[] = []
  for (const line of raw.replace(BIDI_MARKS, '').replace(/\r\n?/g, '\n').split('\n')) {
    const t = line.trim()
    if (CUT_LINE.some((re) => re.test(t))) break
    // A client that pastes our letter back must not «say» our call to action.
    if (/erythro\.ai/i.test(t)) continue
    out.push(t)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** Whole word, Cyrillic and Hebrew included (`\b` is ASCII-only in JS). */
function words(list: string[]): RegExp {
  return new RegExp(`(?<![\\p{L}])(?:${list.join('|')})(?![\\p{L}])`, 'iu')
}

const NO = words([
  'не\\s+(?:надо|нужно|интересно|сейчас|готов[аы]?|актуально|начинаем|будем)',
  'нет,?\\s+спасибо',
  'пока\\s+нет',
  'отпишите',
  'not\\s+(?:now|yet|interested|ready|needed|for\\s+now)',
  'no,?\\s+thanks?',
  'no\\s+thank\\s+you',
  'unsubscribe',
  'don[’\']?t',
  'do\\s+not',
  'לא\\s+(?:עכשיו|מעוניין|מעוניינת|מעוניינים|רלוונטי|צריך|תודה)',
  'הסירו',
])

const START = words([
  'начина(?:ем|йте)',
  'начн[её]м',
  'соглас(?:ен|на|ны)',
  'договорились',
  'поехали',
  'запускаем',
  'start',
  'let[’\']?s\\s+(?:go|start|do\\s+it)',
  'go\\s+ahead',
  'deal',
  'agreed',
  'i[’\']?m\\s+in',
  'מתחילים',
  'נתחיל',
  'מסכים',
  'מסכימה',
  'מסכימים',
  'סגרנו',
  'יאללה',
  'קדימה',
])

const REVIEW = words(['разбор', 'разбора', 'review', 'סקירה'])

/** A bare «yes» to letter 1 (its only question is «start?»): short messages only. */
const SHORT_YES = words(['да', 'давайте', 'делаем', 'бер[её]м', 'ок', 'окей', 'ok', 'okay', 'yes', 'sure', 'כן', 'בסדר', 'סבבה'])
const SHORT_YES_MAX_CHARS = 60
/** Only the first lines decide: a long letter is a conversation for the team, not a «start». */
const INTENT_HEAD_CHARS = 500

/** «start» wins over «review»; a refusal anywhere in the head wins over both. */
export function detectReplyIntent(raw: string): ReplyIntent {
  const head = stripQuotedReply(raw).slice(0, INTENT_HEAD_CHARS)
  if (!head) return 'other'
  if (NO.test(head)) return 'other'
  if (START.test(head)) return 'start'
  if (REVIEW.test(head)) return 'review'
  if (head.length <= SHORT_YES_MAX_CHARS && SHORT_YES.test(head)) return 'start'
  return 'other'
}

/** Auto-replies (vacation, ticket bots) are not answers. */
export function isAutoReply(input: { subject?: string | null; autoSubmitted?: string | null; precedence?: string | null }): boolean {
  const auto = input.autoSubmitted?.trim().toLowerCase()
  if (auto && auto !== 'no') return true
  if (/^(auto_reply|bulk|junk|list)$/i.test(input.precedence?.trim() ?? '')) return true
  return /^(automatic reply|auto(matic)?[- ]?reply|out of (the )?office|автоответ|автоматический ответ|תשובה אוטומטית|מענה אוטומטי)/i.test(
    (input.subject ?? '').replace(BIDI_MARKS, '').trim(),
  )
}

/* ------------------------------------------------------------------ agreement */

/** Median of 5 PageSpeed runs on the phone («before»). */
export type StartSpeedMeasure = {
  at: string
  url: string
  runs: number
  score: number | null
  lcpMs: number | null
  ttfbMs: number | null
  error?: string | null
}

export type StartAgreementInput = {
  locale: NurtureLocale
  site: string
  /** What letter 1 offered (`nurtureLetterOneDeal`). The agreement is for the sprint when there is one. */
  sprint: { areas: NurtureSprintArea[]; priceIls: number } | null
  job: NurtureOffer | null
  /** Job the letter picked even when it was not shown (no sprint and no job → this job). */
  offer: NurtureOffer
  pillars: AuditPillars | null
  /** When the audit report went out (the «before» of the scales). */
  auditAt: string | null
  tracking: NurtureTrackingData | null
  speed: StartSpeedMeasure | null
  /** Client's letter subject: the draft answers in the same thread. */
  replySubject?: string | null
  /** Date of the «before» measurement shown to the client. */
  nowIso: string
}

export type StartAgreement = {
  subject: string
  /** What the agreement covers, for the team note. */
  scope: string
  text: string
  html: string
}

/** Speed job is not taken on an already fast page (price list: score ≥ 75 or LCP < 2.5 s). */
export const START_FAST_SCORE = 75
export const START_FAST_LCP_MS = 2500
/** Server answer slower than this: warn that hosting may cap the result (price list). */
export const START_SLOW_TTFB_MS = 1500
/** Fewer good runs than this: the median is not trusted, the team measures by hand. */
export const START_MIN_RUNS = 3

type AgreementCopy = {
  subjectNew: (site: string) => string
  intro: string
  whatSprint: (areas: string) => string
  whatJob: Record<NurtureOffer, string>
  siteLine: (site: string, homeOnPhone: boolean) => string
  termSprint: string
  termJob: (days: number) => string
  daysTerm: (days: number) => string
  priceSprint: (price: string, area: string) => string
  priceJob: (price: string) => string
  beforeTitle: (date: string) => string
  beforeSpeed: (score: number, lcp: string, runs: number) => string
  beforeSpeedLater: string
  beforeForms: (score: number) => string
  beforeVisibility: (seo: number, ai: number) => string
  beforeAi: (ai: number) => string
  beforeSecurity: (score: number) => string
  beforeAnalytics: (found: string | null) => string
  auditSource: (date: string) => string
  trackingNames: { ga4: string; gtm: string; metaPixel: string; clickMap: string }
  resultTitle: string
  resultSprint: (areaPrice: string) => string
  resultSprintSpeed: string
  resultJob: Record<NurtureOffer, string>
  payment: string
  conditions: string
  slowServer: (sec: string) => string
  alternative: (name: string, price: string, term: string, word: string) => string
  jobName: Record<NurtureOffer, string>
  jobWord: Record<NurtureOffer, string>
  close: string
  hello: string
  seconds: (value: string) => string
  decimal: ',' | '.'
  dateLocale: string
}

function daysRu(n: number): string {
  const tail = n % 10 === 1 && n % 100 !== 11 ? 'рабочий день' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'рабочих дня' : 'рабочих дней'
  return `${n} ${tail}`
}

const RU: AgreementCopy = {
  hello: 'Здравствуйте!',
  subjectNew: (site) => `Соглашение по работам на ${site}`,
  intro:
    'Спасибо, что ответили! Ниже — короткое соглашение. Если всё верно, ответьте «да» на это письмо и пришлите доступ к сайту (админка или хостинг) — начнём в течение рабочего дня.',
  whatSprint: (areas) => `Что делаем: все исправления по вашему отчёту — ${areas}.`,
  whatJob: {
    analytics:
      'Что делаем: настроим аналитику для рекламы — Google Tag Manager, Google Analytics 4, пиксель Meta и карту кликов Clarity; события «заявка», «клик WhatsApp» и «звонок»; проверим, что заявки доходят в рекламные кабинеты.',
    speed:
      'Что делаем: ускорим главную страницу на телефоне — сожмём картинки и переведём их в WebP, уберём лишние скрипты и плагины, настроим кэш и шрифты.',
    leads:
      'Что делаем: поставим на первый экран кнопку WhatsApp с готовым текстом и короткую форму (имя + телефон), заявки будут приходить вам на почту или в WhatsApp.',
    ai: 'Что делаем: подготовим сайт к AI-поиску — файл llms.txt, разметка компании и FAQ, блоки с прямыми ответами на вопросы клиентов (до 5 страниц), открытый доступ для AI-ботов.',
  },
  siteLine: (site, home) => `Сайт: ${site}${home ? ' (скорость — главная страница на телефоне)' : ''}.`,
  termSprint: 'Срок: 3–5 рабочих дней после получения доступа.',
  termJob: (days) => `Срок: ${daysRu(days)} после получения доступа.`,
  daysTerm: daysRu,
  priceSprint: (price, area) => `Цена: ${price} без НДС — по ${area} за каждое направление.`,
  priceJob: (price) => `Цена: ${price} без НДС.`,
  beforeTitle: (date) => `Замер «до» (${date}):`,
  beforeSpeed: (score, lcp, runs) =>
    `— скорость на телефоне (Google PageSpeed, медиана ${runs} замеров): балл ${score} из 100, загрузка главного блока (LCP) ${lcp};`,
  beforeSpeedLater: '— скорость на телефоне: замер Google PageSpeed (медиана 5 замеров) пришлю до начала работ;',
  beforeForms: (score) => `— путь к заявке: ${score} из 100;`,
  beforeVisibility: (seo, ai) => `— видимость: SEO ${seo} из 100, готовность к AI-поиску ${ai} из 100;`,
  beforeAi: (ai) => `— готовность к AI-поиску: ${ai} из 100;`,
  beforeSecurity: (score) => `— безопасность: ${score} из 100;`,
  beforeAnalytics: (found) =>
    found ? `— аналитика: на главной странице есть ${found}, остального не нашли;` : '— аналитика: на главной странице не нашли ни Google Analytics, ни пикселя Meta, ни карты кликов;',
  auditSource: (date) => `Оценки из 100 — по нашему аудиту от ${date}.`,
  trackingNames: { ga4: 'Google Analytics 4', gtm: 'Google Tag Manager', metaPixel: 'пиксель Meta', clickMap: 'карта кликов' },
  resultTitle: 'Как меряем результат:',
  resultSprint: (areaPrice) =>
    `после работ — повторный аудит тем же инструментом. Каждое направление должно стать лучше, чем до; направление, которое лучше не стало, не оплачиваете (минус ${areaPrice}).`,
  resultSprintSpeed: 'Скорость — тем же замером: медиана 5 замеров Google PageSpeed на телефоне, та же страница.',
  resultJob: {
    analytics:
      'тестовая заявка с телефона должна быть видна везде: Tag Manager на всех страницах, просмотры и событие «заявка» в Google Analytics, клики WhatsApp и «позвонить», событие Lead в пикселе Meta, запись визита в карте кликов — 6 из 6.',
    speed:
      'балл Google PageSpeed на телефоне вырастет на 15 и больше или загрузка главного блока (LCP) станет на 30% быстрее либо меньше 2,5 с. Меряем медианой 5 замеров, та же страница.',
    leads:
      'кнопка WhatsApp и форма видны на первом экране телефона без прокрутки; кнопка открывает WhatsApp с готовым текстом; в форме не больше 3 полей; тестовая заявка приходит к вам меньше чем за минуту и видна в аналитике (если она есть). Плюс оценка «Путь к заявке» в повторном аудите выше, чем до.',
    ai: 'файл /llms.txt открывается; разметка компании и FAQ без ошибок (validator.schema.org); блоки FAQ видны на страницах; AI-боты не закрыты в robots.txt. Плюс оценка готовности к AI-поиску в повторном аудите вырастет на 15 и больше. Попадание в ответы ChatGPT не обещаем — его не может обещать никто.',
  },
  payment:
    'Оплата — после результата. После работ делаем тот же замер и присылаем отчёт «до / после». На проверку у вас 3 рабочих дня; оплачиваете, когда увидели результат. Не дотянули до порога — бесплатно дорабатываем до 2 рабочих дней. Если результата всё равно нет — не платите, а изменения по вашему выбору оставим или откатим. Предоплаты нет.',
  conditions:
    'Перед началом сделаем резервную копию сайта. Чтобы гарантия работала: доступ — в течение 5 рабочих дней, а во время работ сайт не меняют другие подрядчики. Если захотите оставить что-то тяжёлое (виджет, большое видео), договоримся об этом заранее.',
  slowServer: (sec) =>
    `Важно: сервер сайта сейчас отвечает за ${sec}. Если причина в хостинге, без его смены скорость может не дотянуть до порога; смена хостинга в цену не входит.`,
  alternative: (name, price, term, word) =>
    `Если удобнее начать с одной работы — «${name}», ${price} без НДС, ${term}, — ответьте «только ${word}», пришлю соглашение на неё.`,
  jobName: {
    analytics: 'Аналитика для рекламы',
    speed: 'Быстрая главная на телефоне',
    leads: 'Быстрая заявка',
    ai: 'Готовность к AI-поиску',
  },
  jobWord: { analytics: 'аналитика', speed: 'скорость', leads: 'заявка', ai: 'AI' },
  close: 'Если что-то нужно поправить — напишите, обсудим.',
  seconds: (v) => `${v} с`,
  decimal: ',',
  dateLocale: 'ru-RU',
}

const EN: AgreementCopy = {
  hello: 'Hello,',
  subjectNew: (site) => `Agreement for the work on ${site}`,
  intro:
    'Thank you for your reply! Below is a short agreement. If it all looks right, reply “yes” to this email and send us access to the site (admin panel or hosting) — we’ll start within one business day.',
  whatSprint: (areas) => `What we do: all the fixes from your report — ${areas}.`,
  whatJob: {
    analytics:
      'What we do: set up analytics for ads — Google Tag Manager, Google Analytics 4, the Meta pixel and a Clarity click map; “inquiry”, “WhatsApp click” and “call” events; we check that inquiries reach your ad accounts.',
    speed:
      'What we do: speed up the home page on phones — compress images and convert them to WebP, remove unneeded scripts and plugins, set up caching and fonts.',
    leads:
      'What we do: put a WhatsApp button with a ready message and a short form (name + phone) on the first screen; inquiries will reach you by email or WhatsApp.',
    ai: 'What we do: prepare the site for AI search — an llms.txt file, company and FAQ markup, blocks with direct answers to customer questions (up to 5 pages), open access for AI bots.',
  },
  siteLine: (site, home) => `Site: ${site}${home ? ' (speed: the home page on phones)' : ''}.`,
  termSprint: 'Timing: 3–5 business days after we get access.',
  termJob: (days) => `Timing: ${days} business day${days === 1 ? '' : 's'} after we get access.`,
  daysTerm: (days) => `${days} business day${days === 1 ? '' : 's'}`,
  priceSprint: (price, area) => `Price: ${price} excl. VAT — ${area} per area.`,
  priceJob: (price) => `Price: ${price} excl. VAT.`,
  beforeTitle: (date) => `“Before” measurement (${date}):`,
  beforeSpeed: (score, lcp, runs) =>
    `— mobile speed (Google PageSpeed, median of ${runs} runs): score ${score} of 100, main content load (LCP) ${lcp};`,
  beforeSpeedLater: '— mobile speed: I’ll send the Google PageSpeed measurement (median of 5 runs) before we start;',
  beforeForms: (score) => `— path to an inquiry: ${score} of 100;`,
  beforeVisibility: (seo, ai) => `— visibility: SEO ${seo} of 100, AI search readiness ${ai} of 100;`,
  beforeAi: (ai) => `— AI search readiness: ${ai} of 100;`,
  beforeSecurity: (score) => `— security: ${score} of 100;`,
  beforeAnalytics: (found) =>
    found ? `— analytics: the home page has ${found}, the rest is missing;` : '— analytics: we found no Google Analytics, no Meta pixel and no click map on the home page;',
  auditSource: (date) => `Scores out of 100 are from our audit of ${date}.`,
  trackingNames: { ga4: 'Google Analytics 4', gtm: 'Google Tag Manager', metaPixel: 'the Meta pixel', clickMap: 'a click map' },
  resultTitle: 'How we measure the result:',
  resultSprint: (areaPrice) =>
    `after the work — a repeat audit with the same tool. Every area must get better than before; an area that doesn’t, you don’t pay for (minus ${areaPrice}).`,
  resultSprintSpeed: 'Speed is measured the same way: median of 5 Google PageSpeed runs on mobile, same page.',
  resultJob: {
    analytics:
      'a test inquiry from a phone shows up everywhere: Tag Manager on every page, page views and the “inquiry” event in Google Analytics, WhatsApp and “call” clicks, a Lead event in the Meta pixel, the visit recorded in the click map — 6 of 6.',
    speed:
      'the Google PageSpeed mobile score goes up by 15 or more, or the main content load (LCP) gets 30% faster or under 2.5 s. Median of 5 runs, same page.',
    leads:
      'the WhatsApp button and the form are visible on the first phone screen without scrolling; the button opens WhatsApp with a ready message; the form has 3 fields at most; a test inquiry reaches you in under a minute and shows in analytics (if you have it). Plus the “path to an inquiry” score in a repeat audit is higher than before.',
    ai: '/llms.txt opens; company and FAQ markup has no errors (validator.schema.org); FAQ blocks are visible on the pages; AI bots are not blocked in robots.txt. Plus the AI readiness score in a repeat audit goes up by 15 or more. We don’t promise ChatGPT will quote you — nobody can promise that.',
  },
  payment:
    'You pay after the result. After the work we take the same measurement and send you a “before / after” report. You have 3 business days to check it; you pay once you’ve seen the result. If we fall short of the threshold, we keep working for free for up to 2 business days. If there’s still no result, you don’t pay, and we keep or roll back the changes — your choice. No prepayment.',
  conditions:
    'We back up the site before we start. For the guarantee to apply: access within 5 business days, and no other contractor changes the site while we work. If you want to keep something heavy (a widget, a large video), we agree on that in advance.',
  slowServer: (sec) =>
    `Important: the site’s server currently takes ${sec} to respond. If hosting is the cause, speed may not reach the threshold without changing it; moving hosting is not included in the price.`,
  alternative: (name, price, term, word) =>
    `If you’d rather start with one job — “${name}”, ${price} excl. VAT, ${term} — reply “only ${word}” and I’ll send an agreement for it.`,
  jobName: {
    analytics: 'Analytics for ads',
    speed: 'Fast home page on mobile',
    leads: 'Fast inquiry',
    ai: 'AI search readiness',
  },
  jobWord: { analytics: 'analytics', speed: 'speed', leads: 'inquiry', ai: 'AI' },
  close: 'If anything needs changing, just write and we’ll discuss it.',
  seconds: (v) => `${v} s`,
  decimal: '.',
  dateLocale: 'en-GB',
}

const HE: AgreementCopy = {
  hello: 'שלום,',
  subjectNew: (site) => `הסכם עבודה עבור ${site}`,
  intro:
    'תודה שעניתם! למטה הסכם קצר. אם הכול נכון, השיבו "כן" למייל הזה ושלחו גישה לאתר (ממשק ניהול או אחסון) — נתחיל תוך יום עבודה.',
  whatSprint: (areas) => `מה עושים: כל התיקונים מהדוח שלכם — ${areas}.`,
  whatJob: {
    analytics:
      'מה עושים: נגדיר אנליטיקה לפרסום — Google Tag Manager, Google Analytics 4, פיקסל Meta ומפת קליקים Clarity; אירועי "פנייה", "קליק וואטסאפ" ו"שיחה"; נבדוק שהפניות מגיעות לחשבונות הפרסום.',
    speed:
      'מה עושים: נאיץ את דף הבית בנייד — נכווץ תמונות ונמיר ל-WebP, נסיר סקריפטים ותוספים מיותרים, נגדיר מטמון וגופנים.',
    leads:
      'מה עושים: נציב במסך הראשון כפתור וואטסאפ עם הודעה מוכנה וטופס קצר (שם + טלפון); הפניות יגיעו אליכם במייל או בוואטסאפ.',
    ai: 'מה עושים: נכין את האתר לחיפוש AI — קובץ llms.txt, סימון חברה ו-FAQ, בלוקים עם תשובות ישירות לשאלות לקוחות (עד 5 עמודים), גישה פתוחה לבוטים של AI.',
  },
  siteLine: (site, home) => `אתר: ${site}${home ? ' (מהירות — דף הבית בנייד)' : ''}.`,
  termSprint: 'זמן: 3–5 ימי עבודה מקבלת הגישה.',
  termJob: (days) => `זמן: ${days === 1 ? 'יום עבודה אחד' : `${days} ימי עבודה`} מקבלת הגישה.`,
  daysTerm: (days) => (days === 1 ? 'יום עבודה אחד' : `${days} ימי עבודה`),
  priceSprint: (price, area) => `מחיר: ${price} לא כולל מע"מ — ${area} לכל תחום.`,
  priceJob: (price) => `מחיר: ${price} לא כולל מע"מ.`,
  beforeTitle: (date) => `מדידת "לפני" (${date}):`,
  beforeSpeed: (score, lcp, runs) =>
    `— מהירות בנייד (Google PageSpeed, חציון של ${runs} מדידות): ציון ${score} מתוך 100, טעינת התוכן הראשי (LCP) ${lcp};`,
  beforeSpeedLater: '— מהירות בנייד: את מדידת Google PageSpeed (חציון של 5 מדידות) אשלח לפני תחילת העבודה;',
  beforeForms: (score) => `— הדרך לפנייה: ${score} מתוך 100;`,
  beforeVisibility: (seo, ai) => `— נראות: SEO ‏${seo} מתוך 100, מוכנות לחיפוש AI ‏${ai} מתוך 100;`,
  beforeAi: (ai) => `— מוכנות לחיפוש AI: ${ai} מתוך 100;`,
  beforeSecurity: (score) => `— אבטחה: ${score} מתוך 100;`,
  beforeAnalytics: (found) =>
    found ? `— אנליטיקה: בדף הבית יש ${found}, את השאר לא מצאנו;` : '— אנליטיקה: בדף הבית לא מצאנו Google Analytics, פיקסל Meta או מפת קליקים;',
  auditSource: (date) => `הציונים מתוך 100 — לפי הביקורת שלנו מ-${date}.`,
  trackingNames: { ga4: 'Google Analytics 4', gtm: 'Google Tag Manager', metaPixel: 'פיקסל Meta', clickMap: 'מפת קליקים' },
  resultTitle: 'איך מודדים את התוצאה:',
  resultSprint: (areaPrice) =>
    `אחרי העבודה — ביקורת חוזרת באותו כלי. כל תחום צריך להשתפר לעומת "לפני"; על תחום שלא השתפר לא משלמים (פחות ${areaPrice}).`,
  resultSprintSpeed: 'מהירות נמדדת באותה דרך: חציון של 5 מדידות Google PageSpeed בנייד, אותו עמוד.',
  resultJob: {
    analytics:
      'פנייה לניסיון מהנייד מופיעה בכל המערכות: Tag Manager בכל העמודים, צפיות ואירוע "פנייה" ב-Google Analytics, קליקים על וואטסאפ ו"התקשר", אירוע Lead בפיקסל Meta, הביקור במפת הקליקים — 6 מתוך 6.',
    speed:
      'ציון Google PageSpeed בנייד יעלה ב-15 ומעלה, או שטעינת התוכן הראשי (LCP) תהיה מהירה ב-30% או מתחת ל-2.5 שניות. חציון של 5 מדידות, אותו עמוד.',
    leads:
      'כפתור הוואטסאפ והטופס נראים במסך הראשון בנייד בלי גלילה; הכפתור פותח וואטסאפ עם הודעה מוכנה; בטופס עד 3 שדות; פנייה לניסיון מגיעה אליכם תוך פחות מדקה ומופיעה באנליטיקה (אם יש). ובנוסף ציון "הדרך לפנייה" בביקורת חוזרת גבוה יותר מ"לפני".',
    ai: 'הקובץ ‎/llms.txt נפתח; סימון החברה וה-FAQ ללא שגיאות (validator.schema.org); בלוקי FAQ נראים בעמודים; בוטים של AI לא חסומים ב-robots.txt. ובנוסף ציון המוכנות ל-AI בביקורת חוזרת יעלה ב-15 ומעלה. לא מבטיחים ש-ChatGPT יצטט אתכם — אף אחד לא יכול להבטיח את זה.',
  },
  payment:
    'משלמים אחרי התוצאה. אחרי העבודה עושים את אותה מדידה ושולחים לכם דוח "לפני / אחרי". יש לכם 3 ימי עבודה לבדוק; משלמים כשראיתם את התוצאה. לא הגענו לסף — ממשיכים לעבוד בחינם עד 2 ימי עבודה. אם עדיין אין תוצאה — לא משלמים, ואת השינויים נשאיר או נחזיר לאחור לבחירתכם. אין תשלום מראש.',
  conditions:
    'לפני שמתחילים נגבה את האתר. כדי שהאחריות תחול: גישה תוך 5 ימי עבודה, ובזמן העבודה ספקים אחרים לא משנים את האתר. אם תרצו להשאיר משהו כבד (וידג׳ט, וידאו גדול), נסכם על זה מראש.',
  slowServer: (sec) =>
    `חשוב: השרת של האתר עונה כרגע תוך ${sec}. אם הסיבה באחסון, בלי להחליף אותו ייתכן שהמהירות לא תגיע לסף; החלפת אחסון לא כלולה במחיר.`,
  alternative: (name, price, term, word) =>
    `אם נוח לכם להתחיל מעבודה אחת — "${name}", ${price} לא כולל מע"מ, ${term} — השיבו "רק ${word}" ואשלח הסכם עליה.`,
  jobName: {
    analytics: 'אנליטיקה לפרסום',
    speed: 'דף בית מהיר בנייד',
    leads: 'פנייה מהירה',
    ai: 'מוכנות לחיפוש AI',
  },
  jobWord: { analytics: 'אנליטיקה', speed: 'מהירות', leads: 'פנייה', ai: 'AI' },
  close: 'אם צריך לשנות משהו — כתבו לי ונדבר.',
  seconds: (v) => `${v} שניות`,
  decimal: '.',
  dateLocale: 'he-IL',
}

const AGREEMENT: Record<NurtureLocale, AgreementCopy> = { ru: RU, en: EN, he: HE }

function fmtDate(iso: string | null, c: AgreementCopy): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  return new Intl.DateTimeFormat(c.dateLocale, {
    timeZone: 'Asia/Jerusalem',
    day: c.dateLocale === 'en-GB' ? 'numeric' : '2-digit',
    month: c.dateLocale === 'en-GB' ? 'short' : '2-digit',
    year: 'numeric',
  }).format(d)
}

function fmtSeconds(ms: number, c: AgreementCopy): string {
  const v = (Math.round(ms / 100) / 10).toFixed(1)
  return c.seconds(c.decimal === ',' ? v.replace('.', ',') : v)
}

/** Speed is in scope: the sprint has the speed area, or the job is the fast home page. */
export function startCoversSpeed(input: Pick<StartAgreementInput, 'sprint' | 'job' | 'offer'>): boolean {
  if (input.sprint) return input.sprint.areas.includes('speed')
  return (input.job ?? input.offer) === 'speed'
}

/** True when the speed median is usable (enough good runs). */
export function startSpeedMeasured(speed: StartSpeedMeasure | null): speed is StartSpeedMeasure & { score: number; lcpMs: number } {
  return Boolean(speed && speed.runs >= START_MIN_RUNS && speed.score != null && speed.lcpMs != null)
}

function trackingFound(t: NurtureTrackingData | null, c: AgreementCopy, locale: NurtureLocale): string | null {
  if (!t) return null
  const found: string[] = []
  if (t.gtm) found.push(c.trackingNames.gtm)
  if (t.ga4) found.push(c.trackingNames.ga4)
  if (t.metaPixel) found.push(c.trackingNames.metaPixel)
  if (t.clickMap) found.push(c.trackingNames.clickMap)
  return found.length ? nurtureJoinList(locale, found) : null
}

/**
 * The agreement draft (client's language). The team reads it before sending — nothing here is sent by itself.
 * Sprint when the report has one (letter 1 named it first), else the single job; the job the letter offered
 * next to the sprint is mentioned as an alternative.
 */
export function buildStartAgreement(input: StartAgreementInput): StartAgreement {
  const { locale } = input
  const c = AGREEMENT[locale]
  const sprint = input.sprint
  const job = sprint ? null : (input.job ?? input.offer)
  const speedInScope = startCoversSpeed(input)
  const auditDate = fmtDate(input.auditAt, c)
  const today = fmtDate(input.nowIso, c) ?? ''
  const p = input.pillars
  const paras: string[] = [c.hello, c.intro]

  // What, where, when, how much.
  const core: string[] = []
  if (sprint) {
    core.push(c.whatSprint(nurtureJoinList(locale, sprint.areas.map((a) => nurtureAreaName(locale, a)))))
  } else if (job) {
    core.push(c.whatJob[job])
  }
  core.push(c.siteLine(input.site, speedInScope))
  if (sprint) {
    core.push(c.termSprint, c.priceSprint(formatIls(sprint.priceIls, locale), formatIls(ENGINEER_HOUR_ILS, locale)))
  } else if (job) {
    core.push(c.termJob(NURTURE_OFFERS[job].days), c.priceJob(formatIls(NURTURE_OFFERS[job].priceIls, locale)))
  }
  paras.push(core.join('\n'))

  // «Before»: PageSpeed median for speed, the audit's scales for the rest.
  const before: string[] = [c.beforeTitle(today)]
  let usesAuditScores = false
  if (speedInScope) {
    before.push(
      startSpeedMeasured(input.speed)
        ? c.beforeSpeed(input.speed.score, fmtSeconds(input.speed.lcpMs, c), input.speed.runs)
        : c.beforeSpeedLater,
    )
  }
  const areas = sprint?.areas ?? []
  if (p && (areas.includes('forms') || job === 'leads')) {
    before.push(c.beforeForms(Math.round(p.leads)))
    usesAuditScores = true
  }
  if (p && areas.includes('visibility')) {
    before.push(c.beforeVisibility(Math.round(p.seo), Math.round(p.ai)))
    usesAuditScores = true
  } else if (p && job === 'ai') {
    before.push(c.beforeAi(Math.round(p.ai)))
    usesAuditScores = true
  }
  if (p && areas.includes('security')) {
    before.push(c.beforeSecurity(Math.round(p.security)))
    usesAuditScores = true
  }
  if (job === 'analytics') before.push(c.beforeAnalytics(trackingFound(input.tracking, c, locale)))
  // The list ends with a full stop, not «;».
  if (before.length > 1) before[before.length - 1] = before[before.length - 1].replace(/;$/, '.')
  if (usesAuditScores && auditDate) before.push(c.auditSource(auditDate))
  if (before.length > 1) paras.push(before.join('\n'))

  // Result thresholds (approved price list).
  const result = sprint
    ? `${c.resultTitle} ${c.resultSprint(formatIls(ENGINEER_HOUR_ILS, locale))}${speedInScope ? ` ${c.resultSprintSpeed}` : ''}`
    : job
      ? `${c.resultTitle} ${c.resultJob[job]}`
      : null
  if (result) paras.push(result)

  paras.push(c.payment)
  paras.push(c.conditions)
  if (speedInScope && input.speed?.ttfbMs != null && input.speed.ttfbMs > START_SLOW_TTFB_MS) {
    paras.push(c.slowServer(fmtSeconds(input.speed.ttfbMs, c)))
  }
  if (sprint && input.job) {
    const alt = input.job
    const term = c.daysTerm(NURTURE_OFFERS[alt].days)
    paras.push(c.alternative(c.jobName[alt], formatIls(NURTURE_OFFERS[alt].priceIls, locale), term, c.jobWord[alt]))
  }
  paras.push(c.close)

  const subjectBase = input.replySubject?.trim()
  const subject = subjectBase
    ? /^(re|ответ|תגובה)\s*:/i.test(subjectBase)
      ? subjectBase
      : `Re: ${subjectBase}`
    : c.subjectNew(input.site)

  const text = [...paras, mailSignatureText(locale)].join('\n\n')
  const rtl = locale === 'he'
  const dir = rtl ? 'rtl' : 'ltr'
  const align = rtl ? 'right' : 'left'
  const pStyle = `margin:0 0 14px;direction:${dir};text-align:${align};`
  const htmlBody = paras.map((para) => `<p style="${pStyle}">${escapeHtml(para).replace(/\n/g, '<br>')}</p>`).join('\n')
  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;">
<div dir="${dir}" style="direction:${dir};text-align:${align};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111111;padding:16px;max-width:600px;">
${htmlBody}
${mailSignatureHtml(locale)}
</div>
</body>
</html>`

  const scope = sprint
    ? `спринт по отчёту (${sprint.areas.map((a) => nurtureAreaName('ru', a)).join(', ')}) — ₪${sprint.priceIls}, 3–5 дней`
    : job
      ? `«${NURTURE_OFFERS[job].teamName}» — ₪${NURTURE_OFFERS[job].priceIls}, ${NURTURE_OFFERS[job].days} дн.`
      : '—'
  return { subject, scope, text, html }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/* ------------------------------------------------------------------ team checks */

const RIGID_PLATFORMS = ['Wix', 'Shopify', 'Squarespace', 'Tilda', 'Webflow']

/**
 * Pre-check before the agreement goes out (price list rule 9): Russian notes for the team.
 * Empty list = nothing to look at.
 */
export function startPrecheck(input: {
  sprint: StartAgreementInput['sprint']
  job: NurtureOffer | null
  offer: NurtureOffer
  speed: StartSpeedMeasure | null
  technologies: unknown
}): string[] {
  const notes: string[] = []
  if (startCoversSpeed(input)) {
    const s = input.speed
    if (!startSpeedMeasured(s)) {
      notes.push(
        `Замер PageSpeed не получился${s?.error ? ` (${s.error})` : ''}${s ? `, удачных прогонов ${s.runs} из 5` : ''}: сделайте 5 замеров вручную на pagespeed.web.dev (телефон) и впишите медиану в соглашение — сейчас там «пришлю до начала работ».`,
      )
    } else {
      if (s.score >= START_FAST_SCORE || s.lcpMs < START_FAST_LCP_MS) {
        notes.push(
          input.sprint
            ? `Сайт уже быстрый (балл ${s.score}, LCP ${(s.lcpMs / 1000).toFixed(1)} с): в спринте скорость может не стать заметно лучше — подумайте, не убрать ли её из соглашения.`
            : `Сайт уже быстрый (балл ${s.score}, LCP ${(s.lcpMs / 1000).toFixed(1)} с): по прайсу работу по скорости не берём — предложите другую работу.`,
        )
      }
      if (s.ttfbMs != null && s.ttfbMs > START_SLOW_TTFB_MS) {
        notes.push(`Сервер отвечает за ${(s.ttfbMs / 1000).toFixed(1)} с: в соглашение добавлено предупреждение про хостинг.`)
      }
    }
  }
  const tech = Array.isArray(input.technologies) ? input.technologies.map((v) => String(v)) : []
  const rigid = RIGID_PLATFORMS.filter((name) => tech.some((t) => t.toLowerCase().includes(name.toLowerCase())))
  if (rigid.length) {
    notes.push(`Платформа ${rigid.join(', ')}: правки ограничены — проверьте, что результат достижим, до отправки.`)
  }
  return notes
}
