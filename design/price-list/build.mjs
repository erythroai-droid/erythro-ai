/**
 * Price list on the company letterhead, EN / RU / HE: writes price-<lang>.html and the PDF files.
 * Service prices come from scripts/assets/site-prices-2026-12-19.mjs (the same data the site got);
 * packages, audits and the AI subscriptions are below — check them against the CMS before a new issue.
 *
 *   node design/price-list/build.mjs            (needs node_modules and Chrome)
 *   PW_ROOT=C:/dev/erythro-ai/package.json node design/price-list/build.mjs   from a worktree
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { SERVICES } from '../../scripts/assets/site-prices-2026-12-19.mjs'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const ISSUE = '2026-12'

const T = {
  ru: {
    dir: 'ltr', sep: '\u00a0', from: (p) => `от ${p}`, brief: 'после брифа', briefL: 'Цена после брифа',
    title: 'Прайс на услуги', date: 'Цены действуют с 19.12.2026',
    h1: 'Сайты, дизайн и ИИ для бизнеса',
    lead: 'Erythro.ai — digital-агентство полного цикла в Эйлате: дизайн, разработка, SEO и ИИ-автоматизация. Опыт основателя в веб-разработке — с 2011 года, больше 300 проектов. Делаем сайты на русском, английском и иврите.',
    foot: 'Erythro.ai · Эйлат, Израиль', page: (i, n) => `Страница ${i} из ${n}`,
    packs: 'Готовые пакеты',
    sites: 'Сайты и разработка', ai: 'ИИ и автоматизация', eng: 'SEO, интеграции и защита', audit: 'Аудит сайта', design: 'Дизайн и брендинг',
    cards: [
      ['Бесплатный старт', '0', 'при подписке на 12 месяцев, {199} в месяц', 'Одностраничный сайт, 5–6 блоков. Хостинг и поддержка на весь год входят в подписку.'],
      ['AI-визитка', '5 000', 'подписка {400} в месяц', 'Быстрый одностраничный сайт с формой заявки и ИИ-чатом, который отвечает на частые вопросы. Хостинг и час поддержки в месяц — в подписке.'],
      ['Бизнес-автоматизация', '19 999', 'подписка {850} в месяц', 'Сайт с админкой на трёх языках, связь с CRM, WhatsApp и рассылками, обучение команды 2–3 часа. Можно разбить на 12 платежей.'],
      ['Корпоративный', 'brief', 'подписка — после брифа', 'Система под ваш процесс: высокие нагрузки, защита, ИИ-агенты, мониторинг 24/7.'],
    ],
    aiOver: {
      0: 'Помогает выбрать товар или услугу, отвечает по вашей базе и каталогу, сложные вопросы передаёт человеку.',
      1: 'Готовит посты, картинки и короткие видео для Facebook, Instagram и YouTube. Вы одобряете их в Telegram.',
    },
    setup: 'настройка, один раз',
    subs: 'Подписка на ИИ-консультанта', subsS: 'Подписка на ИИ-агента для соцсетей', plan: 'Тариф', dialogs: 'Диалогов', content: 'Что входит', month: 'В месяц, ₪', inc: 'В подписке: работа чата и расходы на ИИ, обновление базы знаний, проверка качества ответов и отчёт.', incS: 'В подписке: тексты с переводом, картинки и видео, публикация по графику, ответы на комментарии, управление в Telegram и отчёт раз в месяц.', tiers: ['Старт', 'Стандарт', 'Максимум'],
    posts: (p, v, l) => `${p} постов, ${v} видео, ${l} ${l === 1 ? 'язык' : 'языка'}`,
    aiNote: 'Срок запуска согласуем после брифа. Рекламный бюджет, съёмка товара и платные сообщения WhatsApp в подписку не входят.',
    audits: [
      ['Бесплатный', 'Главная страница: оценка от 0 до 100 и три главных риска.', '0'],
      ['Диагностика', 'До 5 страниц сайта, отчёт в PDF на русском, английском и иврите.', '99', 'промо-цена'],
      ['Pro', 'До 10 страниц, больше 60 проверок, план исправлений и видимость сайта в ИИ-поиске.', '490'],
      ['Ручной', 'Инженер сам проходит сайт: до 15 страниц и 5 сценариев клиента, план работ на 30, 60 и 90 дней. Срок 5–7 дней.', '2 490'],
    ],
    support: 'Поддержка: почасово и пакетом на месяц', dirn: 'Направление', hour: 'Час', pack: 'Пакет на месяц', incl: 'Часов в пакете', upto: (h) => `до ${h}`,
    dirs: ['Дизайн', 'Разработка', 'Инженерные работы', 'ИИ и автоматизация'],
    how: 'Условия',
    terms: [
      'Цены окончательные, НДС не начисляется.',
      '«От» — цена за базовый состав работ. Точную цену и срок называем после брифа и фиксируем письменно до начала работ.',
      'После полной оплаты исходный код и права на дизайн переходят к вам.',
      'Платные лицензии сторонних сервисов, например Cloudflare, оплачиваются отдельно.',
      'Цены могут измениться. Действующие — на сайте {site}.',
    ],
    ctaH: 'С чего начать', cta: 'Напишите, что нужно сделать, — ответим в течение рабочего дня. Или начните с бесплатного аудита сайта: {audit}.',
    mail: 'Почта', wa: 'WhatsApp',
  },
  en: {
    dir: 'ltr', sep: ',', from: (p) => `from ${p}`, brief: 'after the brief', briefL: 'Price after brief',
    title: 'Price list', date: 'Prices valid from 19 December 2026',
    h1: 'Websites, design and AI for business',
    lead: 'Erythro.ai is a full-cycle digital agency in Eilat: design, development, SEO and AI automation. The founder has worked in web development since 2011, with more than 300 projects. We build websites in English, Hebrew and Russian.',
    foot: 'Erythro.ai · Eilat, Israel', page: (i, n) => `Page ${i} of ${n}`,
    packs: 'Ready-made packages',
    sites: 'Websites and development', ai: 'AI and automation', eng: 'SEO, integrations and protection', audit: 'Website audit', design: 'Design and branding',
    cards: [
      ['Free Start', '0', 'with a 12-month subscription, {199} a month', 'A one-page website with 5–6 sections. Hosting and support for the whole year are included in the subscription.'],
      ['AI Smart Card', '5 000', 'subscription {400} a month', 'A fast one-page website with a lead form and an AI chat that answers common questions. Hosting and one hour of support a month are in the subscription.'],
      ['Business Automation', '19 999', 'subscription {850} a month', 'A website with an admin panel in three languages, connected to your CRM, WhatsApp and newsletters, plus 2–3 hours of team training. Can be split into 12 payments.'],
      ['Enterprise', 'brief', 'subscription after the brief', 'A system built around your process: high load, protection, AI agents and 24/7 monitoring.'],
    ],
    aiOver: {
      0: 'Helps visitors choose a product or service, answers from your knowledge base and catalogue, and passes hard questions to a person.',
      1: 'Prepares posts, images and short videos for Facebook, Instagram and YouTube. You approve them in Telegram.',
    },
    setup: 'one-time setup',
    subs: 'AI consultant subscription', subsS: 'Social media agent subscription', plan: 'Plan', dialogs: 'Conversations', content: 'What you get', month: 'Per month, ₪', inc: 'The subscription covers the chat itself and AI costs, knowledge base updates, answer quality checks and a report.', incS: 'The subscription covers texts with translation, images and videos, scheduled publishing, replies to comments, control in Telegram and a monthly report.', tiers: ['Start', 'Standard', 'Maximum'],
    posts: (p, v, l) => `${p} posts, ${v} videos, ${l} ${l === 1 ? 'language' : 'languages'}`,
    aiNote: 'We agree on the launch date after the brief. Ad budget, product photography and paid WhatsApp messages are not included in the subscription.',
    audits: [
      ['Free', 'Home page: a score from 0 to 100 and the three main risks.', '0'],
      ['Diagnostic', 'Up to 5 pages of the site, a PDF report in English, Hebrew and Russian.', '99', 'promo price'],
      ['Pro', 'Up to 10 pages, more than 60 checks, a fix plan and the site’s visibility in AI search.', '490'],
      ['Manual', 'An engineer goes through the site: up to 15 pages and 5 customer journeys, with a 30, 60 and 90-day work plan. Takes 5–7 days.', '2 490'],
    ],
    support: 'Support: by the hour or by the month', dirn: 'Area', hour: 'Hour', pack: 'Monthly package', incl: 'Hours included', upto: (h) => `up to ${h}`,
    dirs: ['Design', 'Development', 'Engineering', 'AI and automation'],
    how: 'Terms',
    terms: [
      'Prices are final; no VAT is added.',
      '“From” is the price of the basic scope. We give the exact price and timeline after the brief and confirm them in writing before work starts.',
      'After full payment, the source code and the rights to the design are yours.',
      'Paid licences of third-party services, such as Cloudflare, are paid separately.',
      'Prices may change. Current prices are on {site}.',
    ],
    ctaH: 'How to start', cta: 'Write to us what you need, and we will reply within one business day. Or start with a free website audit: {audit}.',
    mail: 'Email', wa: 'WhatsApp',
  },
  he: {
    dir: 'rtl', sep: ',', from: (p) => `מ-${p}`, brief: 'לאחר אפיון', briefL: 'מחיר לאחר אפיון',
    title: 'מחירון שירותים', date: 'המחירים בתוקף מ-19.12.2026',
    h1: 'אתרים, עיצוב ו-AI לעסקים',
    lead: 'Erythro.ai היא סוכנות דיגיטל באילת שעושה הכול במקום אחד: עיצוב, פיתוח, SEO ואוטומציה עם AI. המייסד עוסק בפיתוח אתרים משנת 2011, עם יותר מ-300 פרויקטים. בונים אתרים בעברית, באנגלית וברוסית.',
    foot: 'Erythro.ai · אילת, ישראל', page: (i, n) => `עמוד ${i} מתוך ${n}`,
    packs: 'חבילות מוכנות',
    sites: 'אתרים ופיתוח', ai: 'AI ואוטומציה', eng: 'SEO, אינטגרציות והגנה', audit: 'ביקורת אתר', design: 'עיצוב ומיתוג',
    cards: [
      ['התחלה חינם', '0', 'במנוי ל-12 חודשים, {199} לחודש', 'אתר של עמוד אחד, 5–6 אזורים. אירוח ותמיכה לכל השנה כלולים במנוי.'],
      ['כרטיס חכם AI', '5 000', 'מנוי {400} לחודש', "אתר מהיר של עמוד אחד עם טופס לידים וצ'אט AI שעונה על שאלות נפוצות. אירוח ושעת תמיכה בחודש כלולים במנוי."],
      ['אוטומציה עסקית', '19 999', 'מנוי {850} לחודש', 'אתר עם מערכת ניהול בשלוש שפות, חיבור ל-CRM, ל-WhatsApp ולדיוור, והדרכת צוות של 2–3 שעות. אפשר לחלק ל-12 תשלומים.'],
      ['תאגידי', 'brief', 'מנוי — לאחר אפיון', 'מערכת לפי התהליך שלכם: עומסים גבוהים, הגנה, סוכני AI וניטור 24/7.'],
    ],
    aiOver: {
      0: 'עוזר לבחור מוצר או שירות, עונה לפי מאגר הידע והקטלוג שלכם ומעביר שאלות מורכבות לאדם.',
      1: 'מכין פוסטים, תמונות וסרטונים קצרים ל-Facebook, ל-Instagram ול-YouTube. אתם מאשרים אותם ב-Telegram.',
    },
    setup: 'הקמה, חד-פעמי',
    subs: 'מנוי ליועץ AI', subsS: 'מנוי לסוכן AI לרשתות', plan: 'מסלול', dialogs: 'שיחות', content: 'מה מקבלים', month: 'לחודש, ₪', inc: 'המנוי כולל את הפעלת הצ׳אט ועלויות ה-AI, עדכון מאגר הידע, בדיקת איכות התשובות ודוח.', incS: 'המנוי כולל טקסטים עם תרגום, תמונות וסרטונים, פרסום לפי לוח זמנים, מענה לתגובות, ניהול ב-Telegram ודוח חודשי.', tiers: ['התחלה', 'סטנדרט', 'מקסימום'],
    posts: (p, v, l) => `${p} פוסטים, ${v} סרטונים, ${l === 1 ? 'שפה אחת' : l === 2 ? 'שתי שפות' : `${l} שפות`}`,
    aiNote: 'מועד ההשקה נקבע לאחר אפיון. תקציב פרסום, צילום מוצרים והודעות WhatsApp בתשלום אינם כלולים במנוי.',
    audits: [
      ['חינם', 'דף הבית: ציון מ-0 עד 100 ושלושת הסיכונים העיקריים.', '0'],
      ['אבחון', 'עד 5 עמודים באתר, דוח PDF בעברית, באנגלית וברוסית.', '99', 'מחיר מבצע'],
      ['Pro', 'עד 10 עמודים, יותר מ-60 בדיקות, תוכנית תיקונים ונראות האתר בחיפוש AI.', '490'],
      ['ידני', 'מהנדס עובר על האתר בעצמו: עד 15 עמודים ו-5 מסלולי לקוח, ותוכנית עבודה ל-30, 60 ו-90 יום. נמשך 5–7 ימים.', '2 490'],
    ],
    support: 'תמיכה: לפי שעה או חבילה חודשית', dirn: 'תחום', hour: 'שעה', pack: 'חבילה חודשית', incl: 'שעות בחבילה', upto: (h) => `עד ${h}`,
    dirs: ['עיצוב', 'פיתוח', 'הנדסה', 'AI ואוטומציה'],
    how: 'תנאים',
    terms: [
      'המחירים סופיים ולא מתווסף להם מע״מ.',
      '״מ-״ הוא המחיר להיקף הבסיסי. מחיר מדויק ולוח זמנים נמסרים לאחר אפיון ומאושרים בכתב לפני תחילת העבודה.',
      'לאחר תשלום מלא, קוד המקור והזכויות בעיצוב עוברים אליכם.',
      'רישיונות בתשלום של שירותי צד שלישי, למשל Cloudflare, משולמים בנפרד.',
      'המחירים עשויים להשתנות. המחירים העדכניים נמצאים באתר {site}.',
    ],
    ctaH: 'איך מתחילים', cta: 'כתבו לנו מה צריך, ונענה בתוך יום עסקים אחד. אפשר גם להתחיל מביקורת אתר חינם: {audit}.',
    mail: 'אימייל', wa: 'WhatsApp',
  },
}

// Approved on 2026-12-19 (docs/reports/ai-agents-pricing-2026-12.md)
const CONSULTANT = [['300', '490'], ['1 000', '990'], ['2 500', '1 990']]
const SOCIAL = [[12, 2, 1, '1 490'], [20, 4, 2, '2 490'], [30, 8, 3, '3 900']]
const HOURS = [20, 10, 25, 12]
const AREAS = ['design-branding', 'development', 'enterprise-engineering', 'ai-automation']

function html(lang) {
  const t = T[lang]
  const num = (p) => String(p).replace(' ', t.sep)
  const ils = (p) => `<bdi dir="ltr">₪${num(p)}</bdi>`
  const home = `https://erythro.ai${lang === 'en' ? '' : `/${lang}`}`
  const link = (href, text) => `<a href="${href}"><bdi dir="ltr">${text}</bdi></a>`
  const row = (name, text, price, small) =>
    `<div class="r"><div><strong>${name}</strong><span>${text}</span></div><b>${price}${small ? `<small>${small}</small>` : ''}</b></div>`
  const isJob = (r) => r.prefix === 'from' || r.prefix === 'setup'
  const jobs = (area, over = {}) =>
    SERVICES[area].filter(isJob).map((r, i) => {
      const [name, text] = r.text[lang]
      const price = r.onRequest ? t.brief : r.prefix === 'setup' ? ils(r.price) : t.from(ils(r.price))
      return row(name, over[i] || text, price, over[i] ? t.setup : '')
    }).join('')
  const sec = (title, body) => `<div class="sec"><h2>${title}</h2>${body}</div>`
  const table = (head, rows) =>
    `<table><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows
      .map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`

  const cards = `<div class="cards">${t.cards.map(([n, p, s, d]) =>
    `<div class="card"><h3>${n}</h3><div class="price">${p === 'brief' ? t.briefL : ils(p)}</div><small>${s.replace(/\{(\d+)\}/, (_, x) => ils(x))}</small><span>${d}</span></div>`).join('')}</div>`
  const rate = (area, prefix) => ils(SERVICES[area].find((r) => r.prefix === prefix).price)

  const pages = [
    `<div class="title-block"><div class="label">${t.title}</div><h1>${t.h1}</h1><div class="sub">${t.date}</div></div>
     <p class="lead">${t.lead}</p>${sec(t.packs, `<div style="height:4pt"></div>${cards}`)}${sec(t.sites, `<div class="rows">${jobs('development')}</div>`)}`,
    `${sec(t.ai, `<div class="rows">${jobs('ai-automation', t.aiOver)}</div>`)}
     <div class="two"><div><h3 class="t">${t.subs}</h3>${table([t.plan, t.dialogs, t.month], CONSULTANT.map(([d, p], i) => [t.tiers[i], num(d), num(p)]))}<p class="note">${t.inc}</p></div>
     <div><h3 class="t">${t.subsS}</h3>${table([t.plan, t.content, t.month], SOCIAL.map(([a, b, c, p], i) => [t.tiers[i], t.posts(a, b, c), num(p)])).replaceAll(/<td class="n">(?=\d+ )/g, '<td class="n" style="font-weight:400;white-space:normal">')}<p class="note">${t.incS}</p></div></div>
     <p class="note">${t.aiNote}</p>`,
    `${sec(t.eng, `<div class="rows">${jobs('enterprise-engineering')}</div>`)}${sec(t.audit, `<div class="rows">${t.audits.map(([n, d, p, s]) => row(n, d, ils(p), s)).join('')}</div>`)}${sec(t.support, table([t.dirn, t.hour, t.pack, t.incl], AREAS.map((a, i) => [t.dirs[i], rate(a, 'hour'), rate(a, 'month'), t.upto(HOURS[i])])))}`,
    `${sec(t.design, `<div class="rows dense">${jobs('design-branding')}</div>`)}
     ${sec(t.how, `<div style="height:4pt"></div><ul class="bul">${t.terms.map((x) => `<li>${x.replace('{site}', link(home, 'erythro.ai'))}</li>`).join('')}</ul>`)}
     <div class="cta"><h2>${t.ctaH}</h2><p>${t.cta.replace('{audit}', link(`${home}/audit`, 'erythro.ai/audit'))}</p>
     <p>${t.mail}: ${link('mailto:team@erythro.ai', 'team@erythro.ai')} · ${t.wa}: ${link('https://wa.me/972505308305', '+972 50 530 83 05')}</p></div>`,
  ]
  const page = (body, i) => `<section class="page">
  <header class="lh-head"><a href="${home}"><img src="../letterheads/logo.svg" alt="erythro.ai"></a><div class="contacts"><span>erythro.ai</span><span>team@erythro.ai</span><span>+972 50 530 83 05</span></div></header>
  <hr class="lh-rule">
  <main>${body}</main>
  <footer class="lh-foot"><div><span>${t.foot} · ${t.date}</span><span>${t.page(i + 1, pages.length)}</span></div></footer>
</section>`
  const out = `<!doctype html>
<html lang="${lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
<title>${t.title} — Erythro.ai</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="../letterheads/styles.css">
<link rel="stylesheet" href="price.css">
</head>
<body>
${pages.map(page).join('\n')}
</body>
</html>
`
  // no line break inside «ИИ-поиск»
  return out
    .replaceAll('ИИ-', 'ИИ\u2011')
    // Hebrew: keep «ל-WhatsApp» together and a Latin list in brackets in its own order
    .replace(/[\u05d0-\u05ea]+-[A-Za-z]+/g, '<nobr>$&</nobr>')
    .replace(lang === 'he' ? 'Java Spring Boot, Payload CMS, PostgreSQL' : /$^/, '<nobr><bdi dir="ltr">$&</bdi></nobr>')
}

const { chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('@playwright/test')
const browser = await chromium.launch({ channel: 'chrome' })
for (const lang of Object.keys(T)) {
  const file = path.join(DIR, `price-${lang}.html`)
  fs.writeFileSync(file, html(lang))
  const tab = await browser.newPage({ viewport: { width: 900, height: 1200 } })
  await tab.goto(pathToFileURL(file).href, { waitUntil: 'networkidle' })
  await tab.evaluate(() => document.fonts.ready)
  const fit = await tab.evaluate(() => [...document.querySelectorAll('.page')].map((p) => {
    const main = p.querySelector('main').getBoundingClientRect()
    const foot = p.querySelector('.lh-foot').getBoundingClientRect()
    const wide = [...p.querySelectorAll('main *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).length
    return { free: Math.round((foot.top - main.bottom) * 0.75), over: p.scrollHeight - p.clientHeight, wide }
  }))
  await tab.pdf({ path: path.join(DIR, `Erythro.ai-price-${ISSUE}-${lang.toUpperCase()}.pdf`), preferCSSPageSize: true, printBackground: true, tagged: true })
  console.log(lang, JSON.stringify(fit))
  if (process.env.SHOTS) {
    for (const [i, p] of (await tab.locator('.page').all()).entries()) await p.screenshot({ path: path.join(process.env.SHOTS, `${lang}-${i + 1}.png`) })
  }
  await tab.close()
}
await browser.close()
