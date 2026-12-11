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

const KICKER: Record<AuditLpLocale, string> = {
  en: 'Free audit · Speed, forms & GEO',
  ru: 'Бесплатный аудит · Скорость, формы и GEO',
  he: 'אודיט חינמי · מהירות, טפסים ו-GEO',
}

const FORM_SUB: Record<AuditLpLocale, string> = {
  en: 'Enter your website and email — we check mobile speed, lead forms and what to fix first.',
  ru: 'Укажите сайт и email — проверим скорость на мобильных, формы заявок и что исправить в первую очередь.',
  he: 'הזינו אתר ואימייל — נבדוק מהירות במובייל, טפסי לידים ומה לתקן קודם.',
}

// LinkedIn banners (2026-12-08). The ads run in EN: headline and first sentence of `sub` are the banner text word for word.
// RU / HE are translations, so the same headline stays after the header language switch (it keeps `utm_content`).
const SAFE: Record<AuditLpLocale, LeakLpAdHero> = {
  en: {
    kicker: KICKER.en,
    l1: 'Your ads work.',
    l2: 'Your website leaks the leads.',
    sub: 'See where paid clicks drop before the form — in 5 min. We test mobile speed and lead forms, then rank every fix by its impact.',
    formHeading: 'See where clicks drop',
    formSub: FORM_SUB.en,
  },
  ru: {
    kicker: KICKER.ru,
    l1: 'Реклама работает.',
    // One line at 60px in the 596px text column (1280+); "А сайт теряет заявки." was 2px too wide and broke after "А сайт".
    l2: 'Сайт теряет заявки.',
    sub: 'Узнайте за 5 минут, где платные клики теряются до формы. Проверяем скорость на мобильных и формы заявок, затем ранжируем исправления по эффекту.',
    formHeading: 'Где теряются клики',
    formSub: FORM_SUB.ru,
  },
  he: {
    kicker: KICKER.he,
    l1: 'הפרסום שלכם עובד.',
    l2: 'האתר מאבד את הלידים.',
    sub: 'גלו תוך 5 דקות איפה קליקים ממומנים נעלמים לפני הטופס. בודקים מהירות במובייל וטפסי לידים, ומדרגים כל תיקון לפי ההשפעה שלו.',
    formHeading: 'איפה הקליקים נעלמים',
    formSub: FORM_SUB.he,
  },
}

const WALLET: Record<AuditLpLocale, LeakLpAdHero> = {
  en: {
    kicker: KICKER.en,
    l1: 'Paid clicks up.',
    l2: 'Conversions down?',
    sub: 'Find what’s leaking leads on your landing page. We test mobile speed and lead forms, then rank every fix by its impact — in 5 min.',
    formHeading: 'Find what’s leaking leads',
    formSub: FORM_SUB.en,
  },
  ru: {
    kicker: KICKER.ru,
    // "Платных кликов больше." did not fit the line and left "больше." alone.
    l1: 'Клики растут.',
    l2: 'А заявок меньше?',
    sub: 'Найдите, где лендинг теряет заявки. Проверяем скорость на мобильных и формы заявок, затем ранжируем исправления по эффекту — за 5 минут.',
    formHeading: 'Найдите, где теряются заявки',
    formSub: FORM_SUB.ru,
  },
  he: {
    kicker: KICKER.he,
    l1: 'יותר קליקים ממומנים.',
    l2: 'פחות המרות?',
    sub: 'גלו איפה דף הנחיתה מאבד לידים. בודקים מהירות במובייל וטפסי לידים, ומדרגים כל תיקון לפי ההשפעה שלו — תוך 5 דקות.',
    formHeading: 'גלו איפה הלידים נעלמים',
    formSub: FORM_SUB.he,
  },
}

/** `utm_content=ad_leak_wallet*` → wallet banner, any other `ad_leak_*` → safe banner, anything else → default hero. */
export function leakLpAdHero(locale: AuditLpLocale, utmContent: string | string[] | undefined): LeakLpAdHero | null {
  const content = (Array.isArray(utmContent) ? utmContent[0] : utmContent)?.trim().toLowerCase() ?? ''
  if (!content.startsWith('ad_leak_')) return null
  return (content.startsWith('ad_leak_wallet') ? WALLET : SAFE)[locale]
}
