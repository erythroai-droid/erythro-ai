import type { PageFaqBlock } from '@/lib/pageFaq'
import { staticAuditPricingPlans } from '@/lib/auditPricingPlans'

export type Localized = { en: string; ru: string; he: string }

export type AuditTabId = 'audit' | 'how' | 'pricing'

export function tAudit(field: Localized, locale: string): string {
  return field[locale as keyof Localized] || field.en
}

/**
 * Stale machine-translated Hebrew still stored on the `audit-page` CMS global.
 * `fetchAuditPage` prefers the code fallback when a CMS string matches.
 */
export function isStaleAuditHebrew(value: string): boolean {
  const s = value.trim()
  if (!s) return false
  if (/^0[1-9]$/.test(s)) return true
  return (
    /מפה אינה נדרשת/.test(s) ||
    /רומנית/.test(s) ||
    /הולנדית/.test(s) ||
    /המעבדה מסירה/.test(s) ||
    /^שלח את כתובת/.test(s) ||
    /מצלמת/.test(s) ||
    /הונגרית/.test(s) ||
    /אנגליה\s*\/\s*רוסית/.test(s) ||
    /משא ומתן על הנחה/.test(s) ||
    /עקיפת המשפך/.test(s) ||
    /מדריך וגודל/.test(s) ||
    /דליפות פרסומות/.test(s) ||
    /60\+\s*אנשים/.test(s) ||
    /ללא כרטיס(?!\s*אשראי)/.test(s) ||
    /או סוכנות\?/.test(s) ||
    /הזמן ביקורת/.test(s) ||
    /^הצלחה!?$/.test(s)
  )
}

export const AUDIT_WEBSITE_UNREACHABLE = {
  en: 'This website was not found. Check the address.',
  ru: 'Такой сайт не найден. Проверьте адрес.',
  he: 'האתר לא נמצא. בדקו את הכתובת.',
} satisfies Localized

export const AUDIT_WEBSITE_PLATFORM = {
  en: 'Enter your business website — not YouTube, Instagram, Facebook, LinkedIn or similar.',
  ru: 'Укажите сайт бизнеса — не YouTube, Instagram, Facebook, LinkedIn и подобные платформы.',
  he: 'הזינו אתר עסקי — לא YouTube, Instagram, Facebook, LinkedIn או פלטפורמות דומות.',
} satisfies Localized

export function tAuditWebsiteUnreachable(field: Localized | undefined, locale: string): string {
  return tAudit(field ?? AUDIT_WEBSITE_UNREACHABLE, locale)
}

export function tAuditWebsitePlatform(field: Localized | undefined, locale: string): string {
  return tAudit(field ?? AUDIT_WEBSITE_PLATFORM, locale)
}

/** Paid checkout: the lab IP gets a bot challenge, the audit cannot run (PIT-150). */
export const AUDIT_WEBSITE_BOT_PROTECTED = {
  en: 'Your site is behind bot protection and our lab cannot check it. Add IP 46.202.155.56 to the allowlist (Cloudflare, AWS WAF, hosting panel), then click the button again.',
  ru: 'Сайт закрыт защитой от ботов, наша лаборатория не может его проверить. Добавьте IP 46.202.155.56 в allowlist (Cloudflare, AWS WAF, панель хостинга) и нажмите кнопку ещё раз.',
  he: 'האתר מוגן מפני בוטים והמעבדה שלנו לא יכולה לבדוק אותו. הוסיפו את ה-IP ‏46.202.155.56 לרשימת ההיתרים (Cloudflare, AWS WAF, לוח הבקרה של האחסון) ולחצו שוב על הכפתור.',
} satisfies Localized

export function tAuditWebsiteBotProtected(locale: string): string {
  return tAudit(AUDIT_WEBSITE_BOT_PROTECTED, locale)
}

export const auditPage = {
  slug: 'audit',
  title: {
    en: 'Free AI Website Audit & AI Visibility Tool',
    ru: 'Бесплатный AI-аудит сайта и AI Visibility',
    // Keep a single space after «AI» — CMS once left a double space when «בחינם» was removed.
    he: 'ביקורת אתר AI וכלי נראות AI',
  } satisfies Localized,
  /**
   * `<title>` only (H1 stays `title`). Hub + paid audits: SEO / GEO / AI-visibility intent,
   * no «free» — free intent belongs to the `ai-audit-{locale}` LP (SEO audit 2026-12-03, п.3).
   */
  seoTitle: {
    en: 'AI Website Audit: SEO, GEO & AI Visibility Check | Erythro.ai',
    ru: 'AI-аудит сайта: SEO, GEO и видимость в ChatGPT | Erythro.ai',
    he: 'ביקורת AI לאתר: בדיקת SEO, GEO ונראות ב-ChatGPT | Erythro.ai',
  } satisfies Localized,
  metaDescription: {
    en: "Get an instant free AI website audit. Test mobile PageSpeed, conversion risks, UX friction, and your brand's AI visibility score across ChatGPT & Perplexity.",
    ru: 'Мгновенный бесплатный AI-аудит сайта: PageSpeed mobile, риски конверсии, UX и AI Visibility в ChatGPT и Perplexity. Оценка 0–100 и топ-3 риска.',
    he: 'ביקורת אתר AI: בדיקת מהירות, UX, SEO ומוכנות לחיפוש ב-ChatGPT ו-Perplexity. ציון 0–100 ו-3 סיכונים מובילים. קבלו דוח מוכן לעסק!',
  } satisfies Localized,
  tabs: {
    audit: {
      en: 'AI Audit',
      ru: 'AI Аудит',
      he: 'ביקורת AI',
    } satisfies Localized,
    how: {
      en: 'How it works',
      ru: 'Как это работает',
      he: 'איך זה עובד',
    } satisfies Localized,
    pricing: {
      en: 'Pricing',
      ru: 'Цены',
      he: 'מחירים',
    } satisfies Localized,
  },
  form: {
    heading: {
      en: 'Free AI Visibility audit',
      ru: 'Бесплатный аудит AI Visibility',
      he: 'ביקורת נראות AI בחינם',
    } satisfies Localized,
    intro: {
      en: 'Includes AI Search Visibility (ChatGPT, Claude, Perplexity) + Full CRO & Speed Audit. Enter your site URL, contacts, and report language — score 0–100, top-3 risks, and what your plan unlocks.',
      ru: 'Includes AI Search Visibility (ChatGPT, Claude, Perplexity) + полный CRO и Speed Audit. Укажите URL, контакты и язык отчёта — оценка 0–100, топ-3 риска и то, что открывает тариф.',
      he: 'Includes AI Search Visibility (ChatGPT, Claude, Perplexity) + בדיקת CRO ומהירות מלאה. הזינו כתובת אתר, פרטי קשר ושפת דוח — ציון 0–100, 3 סיכונים עיקריים ומה שהחבילה פותחת.',
    } satisfies Localized,
    introNote: {
      en: 'Free preview audit: one domain per user every 7 days.',
      ru: 'Бесплатный превью-аудит: один домен на пользователя раз в 7 дней.',
      he: 'ביקורת תצוגה מקדימה חינמית: דומיין אחד למשתמש פעם ב-7 ימים.',
    } satisfies Localized,
    requiredNote: {
      en: 'Required field',
      ru: 'Обязательное поле',
      he: 'שדה חובה',
    } satisfies Localized,
    website: {
      en: 'Website URL',
      ru: 'Адрес сайта',
      he: 'כתובת אתר',
    } satisfies Localized,
    websitePlaceholder: {
      en: 'example.com',
      ru: 'example.com',
      he: 'example.com',
    } satisfies Localized,
    websiteInvalid: {
      en: 'Enter a valid domain or URL',
      ru: 'Введите корректный домен или URL',
      he: 'הזינו דומיין או כתובת URL תקינים',
    } satisfies Localized,
    websiteUnreachable: AUDIT_WEBSITE_UNREACHABLE,
    websitePlatform: AUDIT_WEBSITE_PLATFORM,
    auditLanguage: {
      en: 'Audit report language',
      ru: 'Язык отчёта аудита',
      he: 'שפת דוח הביקורת',
    } satisfies Localized,
    auditLanguageOptions: {
      en: { en: 'English', ru: 'Английский', he: 'אנגלית' },
      ru: { en: 'Russian', ru: 'Русский', he: 'רוסית' },
      he: { en: 'Hebrew', ru: 'Иврит', he: 'עברית' },
    },
    submit: {
      en: 'Request a free audit',
      ru: 'Заказать бесплатный аудит',
      he: 'להזמין ביקורת חינם',
    } satisfies Localized,
    success: {
      en: 'Thank you! We will run your audit and contact you shortly.',
      ru: 'Спасибо! Мы проведём аудит и свяжемся с вами в ближайшее время.',
      he: 'תודה! נריץ את הביקורת וניצור איתכם קשר בהקדם.',
    } satisfies Localized,
  },
  how: {
    kicker: {
      en: 'Lab protocol',
      ru: 'Протокол лаборатории',
      he: 'פרוטוקול המעבדה',
    } satisfies Localized,
    heroTitle: {
      en: 'How the audit works',
      ru: 'Как работает аудит',
      he: 'איך עובדת הביקורת',
    } satisfies Localized,
    heroIntro: {
      en: 'The lab runs a commercial QA audit on five scorecard scales: Speed & Mobile UX, Lead gen & Forms, SEO & Visibility, Security & Stability, and AI Visibility & Brand Discovery. You get a 0–100 score with a letter grade (A+–F). How much of the site is crawled — and in how many languages — depends on the plan.',
      ru: 'Лаборатория проводит коммерческий QA-аудит по пяти шкалам scorecard: скорость и мобильный UX, лиды и формы, SEO и видимость, безопасность и стабильность, AI Visibility & Brand Discovery. Вы получаете оценку 0–100 с грейдом (A+–F). Сколько страниц снимается и на скольких языках — зависит от тарифа.',
      he: 'המעבדה מבצעת ביקורת QA מסחרית בחמש סקאלות: מהירות ו-UX למובייל, לידים וטפסים, SEO ונראות, אבטחה ויציבות, נראות AI וגילוי מותג. אתם מקבלים ציון 0–100 עם דרגה (A+–F). כמה עמודים נסרקים — ובכמה שפות — תלוי בחבילה.',
    } satisfies Localized,
    stats: [
      {
        en: '60+ signal types',
        ru: '60+ типов сигналов',
        he: '60+ סוגי אותות',
      },
      {
        en: '5 scorecard scales',
        ru: '5 шкал scorecard',
        he: '5 סקאלות scorecard',
      },
      {
        en: '1 or 3 languages',
        ru: '1 или 3 языка',
        he: 'שפה אחת או 3',
      },
      {
        en: 'Lighthouse × 2',
        ru: 'Lighthouse × 2',
        he: 'Lighthouse × 2',
      },
      {
        en: '1 / 5 / 10 URLs',
        ru: '1 / 5 / 10 URL',
        he: '1 / 5 / 10 כתובות',
      },
    ] satisfies Localized[],
    stepsHeading: {
      en: 'Three steps to a clear picture',
      ru: 'Три шага к понятной картине',
      he: 'שלושה שלבים לתמונה ברורה',
    } satisfies Localized,
    steps: [
      {
        label: { en: 'Step 1', ru: 'Шаг 1', he: 'שלב 1' } satisfies Localized,
        title: {
          en: 'Send your site URL',
          ru: 'Отправьте URL сайта',
          he: 'שלחו את כתובת האתר',
        } satisfies Localized,
        body: {
          en: 'Leave the domain, contacts, and report language. No credit card needed for the free preview.',
          ru: 'Укажите домен, контакты и язык отчёта. Для бесплатного превью банковская карта не нужна.',
          he: 'השאירו דומיין, פרטי קשר ושפת דוח. לתצוגה מקדימה חינמית לא נדרש כרטיס אשראי.',
        } satisfies Localized,
      },
      {
        label: { en: 'Step 2', ru: 'Шаг 2', he: 'שלב 2' } satisfies Localized,
        title: {
          en: 'The lab crawls by plan',
          ru: 'Лаборатория снимает по тарифу',
          he: 'המעבדה סורקת לפי חבילה',
        } satisfies Localized,
        body: {
          en: 'Free: homepage in the report language. Diagnostic: EN, RU and HE, up to 5 funnel URLs. Pro: up to 10 URLs. Same protocol on every run: PageSpeed (mobile + desktop), forms, SEO, security headers, AI Visibility, Agent Readiness, and LanguageTool spelling on EN/RU. Mobile viewport: iPhone SE 375×667.',
          ru: 'Free: главная на языке отчёта. Diagnostic: EN, RU и HE, до 5 URL воронки. Pro: до 10 URL. Один протокол: PageSpeed (mobile + desktop), формы, SEO, security-заголовки, AI Visibility, Agent Readiness и орфография LanguageTool на EN/RU. Мобильная вёрстка — iPhone SE 375×667.',
          he: 'Free: דף הבית בשפת הדוח. Diagnostic: EN, RU ו-HE, עד 5 כתובות משפך. Pro: עד 10 כתובות. אותו פרוטוקול: PageSpeed (מובייל + דסקטופ), טפסים, SEO, כותרות אבטחה, נראות AI, Agent Readiness ואיות LanguageTool ב-EN/RU. מובייל: iPhone SE 375×667.',
        } satisfies Localized,
      },
      {
        label: { en: 'Step 3', ru: 'Шаг 3', he: 'שלב 3' } satisfies Localized,
        title: {
          en: 'You get a score and next steps',
          ru: 'Вы получаете оценку и следующие шаги',
          he: 'מקבלים ציון וצעדים הבאים',
        } satisfies Localized,
        body: {
          en: 'Score 0–100 with a letter grade (A+–F) and the top-3 conversion risks. HTML report in the language you choose. Free: scorecard, top-3, and Lighthouse. Diagnostic unlocks summary cards and up to 5 funnel URLs. Pro unlocks up to 10 URLs, the full 60+ checklist, the fix plan, and Funnel review — an AI verdict on the path to a lead.',
          ru: 'Оценка 0–100 с грейдом (A+–F) и топ-3 риски конверсии. HTML-отчёт на выбранном языке. Free: scorecard, топ-3 и Lighthouse. Diagnostic открывает сводные карточки и до 5 URL воронки. Pro — до 10 URL, полный чеклист 60+, план правок и Funnel review: AI-вердикт по пути к заявке.',
          he: 'ציון 0–100 עם דרגה (A+–F) ו-3 סיכוני המרה עיקריים. דוח HTML בשפה שבחרתם. Free: scorecard, טופ-3 ו-Lighthouse. Diagnostic פותח כרטיסי סיכום ועד 5 כתובות משפך. Pro — עד 10 כתובות, צ׳ק-ליסט 60+ מלא, תוכנית תיקון ו-Funnel review: פסק דין AI על הדרך לליד.',
        } satisfies Localized,
      },
    ],
    methodologyTitle: {
      en: 'Five scales behind your score',
      ru: 'Пять шкал вашей оценки',
      he: 'חמש סקאלות מאחורי הציון',
    } satisfies Localized,
    weightNote: {
      en: 'of the score',
      ru: 'веса оценки',
      he: 'ממשקל הציון',
    } satisfies Localized,
    methodologyIntro: {
      en: 'The overall score is weighted by business impact: what slows the site, blocks leads, hurts search, creates risk, or leaves the brand invisible to AI tools. The five scales summarise the lab — they are not the whole protocol.',
      ru: 'Итоговый балл взвешен по влиянию на бизнес: что тормозит сайт, ломает заявки, мешает поиску, создаёт риски и делает бренд «невидимым» для AI-инструментов. Пять шкал — это свод лаборатории, а не весь протокол.',
      he: 'הציון הכולל משוקלל לפי השפעה עסקית: מה מאט את האתר, חוסם לידים, פוגע בחיפוש, יוצר סיכון או משאיר את המותג בלתי נראה לכלי AI. חמש הסקאלות מסכמות את המעבדה — הן לא כל הפרוטוקול.',
    } satisfies Localized,
    pillars: [
      {
        weight: '27%',
        title: {
          en: 'Speed & Mobile UX',
          ru: 'Скорость и мобильный UX',
          he: 'מהירות ו-UX למובייל',
        } satisfies Localized,
        body: {
          en: 'Google PageSpeed (mobile + desktop), TTFB, horizontal overflow at iPhone SE 375×667, and mobile layout issues.',
          ru: 'Google PageSpeed (mobile + desktop), TTFB, горизонтальный overflow на iPhone SE 375×667 и проблемы мобильной вёрстки.',
          he: 'Google PageSpeed (מובייל + דסקטופ), TTFB, overflow אופקי ב-iPhone SE 375×667 ובעיות פריסה במובייל.',
        } satisfies Localized,
      },
      {
        weight: '22%',
        title: {
          en: 'Lead gen & Forms',
          ru: 'Лидогенерация и формы',
          he: 'לידים וטפסים',
        } satisfies Localized,
        body: {
          en: 'Contact forms (name, email, phone, submit), anti-spam (Turnstile, reCAPTCHA, hCaptcha, honeypot), chat/messengers (wa.me, t.me), and JS errors that break the funnel.',
          ru: 'Формы заявок (имя, email, телефон, submit), антиспам (Turnstile, reCAPTCHA, hCaptcha, honeypot), чат/мессенджеры (wa.me, t.me) и JS-ошибки, которые ломают воронку.',
          he: 'טפסי לידים (שם, אימייל, טלפון, שליחה), אנטי-ספאם (Turnstile, reCAPTCHA, hCaptcha, honeypot), צ׳אט/מסרים (wa.me, t.me) ושגיאות JS ששוברות את המשפך.',
        } satisfies Localized,
      },
      {
        weight: '22%',
        title: {
          en: 'SEO & Visibility',
          ru: 'SEO и видимость',
          he: 'SEO ונראות',
        } satisfies Localized,
        body: {
          en: 'robots.txt, sitemap, canonical, hreflang, Open Graph for messengers, favicon, Lighthouse SEO, and broken funnel pages.',
          ru: 'robots.txt, sitemap, canonical, hreflang, Open Graph для мессенджеров, favicon, Lighthouse SEO и битые страницы воронки.',
          he: 'robots.txt, sitemap, canonical, hreflang, Open Graph למסרים, favicon, Lighthouse SEO ועמודי משפך שבורים.',
        } satisfies Localized,
      },
      {
        weight: '18%',
        title: {
          en: 'Security & Stability',
          ru: 'Безопасность и стабильность',
          he: 'אבטחה ויציבות',
        } satisfies Localized,
        body: {
          en: 'HTTPS, six security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), 4xx/5xx responses, and runtime JS errors.',
          ru: 'HTTPS, шесть security-заголовков (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), ответы 4xx/5xx и runtime-ошибки JS.',
          he: 'HTTPS, שש כותרות אבטחה (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), תגובות 4xx/5xx ושגיאות JS בזמן ריצה.',
        } satisfies Localized,
      },
      {
        weight: '11%',
        title: {
          en: 'AI Visibility & Brand Discovery',
          ru: 'AI Visibility & Brand Discovery',
          he: 'נראות AI וגילוי מותג',
        } satisfies Localized,
        body: {
          en: 'Seven scorecard criteria: llms.txt, MCP manifest, /about, AI-bot rules in robots, Organization schema, llms link, and GA4 dataLayer + consent stub. Agent Readiness (Content-Signal, markdown) is reported separately and does not change the score.',
          ru: 'Семь критериев scorecard: llms.txt, MCP-манифест, /about, правила AI-ботов в robots, Organization schema, ссылка на llms.txt и GA4 dataLayer + consent stub. Agent Readiness (Content-Signal, markdown) — отдельный блок, без веса в оценке.',
          he: 'שבעה קריטריונים ל-scorecard: llms.txt, מניפסט MCP, /about, כללי בוטי AI ב-robots, סכמת Organization, קישור ל-llms.txt ו-GA4 dataLayer + consent stub. Agent Readiness (Content-Signal, markdown) מדווח בנפרד ואינו משנה את הציון.',
        } satisfies Localized,
      },
    ],
    categoriesTitle: {
      en: 'What the lab actually measures',
      ru: 'Что лаборатория снимает',
      he: 'מה המעבדה בודקת בפועל',
    } satisfies Localized,
    categoriesIntro: {
      en: '60+ unique signal types. Site-level checks run once. Page and locale checks follow the plan: Free — the report language and the homepage; Diagnostic — EN / RU / HE and up to 5 URLs; Pro — up to 10. Each finding maps to a concrete check — the scorecard is a summary, not the protocol.',
      ru: '60+ уникальных типов сигналов. Проверки уровня сайта — один раз. Страницы и локали зависят от тарифа: Free — язык отчёта и главная; Diagnostic — EN / RU / HE и до 5 URL; Pro — до 10. Каждая находка привязана к конкретной проверке: scorecard — это свод, не протокол.',
      he: '60+ סוגי אותות ייחודיים. בדיקות ברמת האתר רצות פעם אחת. עמודים ושפות לפי חבילה: Free — שפת הדוח ודף הבית; Diagnostic — EN / RU / HE ועד 5 כתובות; Pro — עד 10. כל ממצא מקושר לבדיקה קונקרטית — ה-scorecard הוא סיכום, לא הפרוטוקול.',
    } satisfies Localized,
    categories: [
      {
        title: {
          en: 'Network & security',
          ru: 'Сеть и безопасность',
          he: 'רשת ואבטחה',
        } satisfies Localized,
        body: {
          en: '13 parameters: HTTPS, homepage HTTP status, TTFB, Server, six headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), 4xx/5xx, and runtime JS (console / PageError).',
          ru: '13 параметров: HTTPS, HTTP-статус главной, TTFB, Server, шесть заголовков (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), ответы 4xx/5xx и runtime JS (console / PageError).',
          he: '13 פרמטרים: HTTPS, סטטוס HTTP של דף הבית, TTFB, Server, שש כותרות (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), 4xx/5xx ו-JS בזמן ריצה (console / PageError).',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Indexing & AI crawlers',
          ru: 'Индексация и AI-боты',
          he: 'אינדוקס ובוטי AI',
        } satisfies Localized,
        body: {
          en: 'robots.txt, sitemap.xml, Sitemap: directive; rules for 8 AI crawlers (GPTBot, ChatGPT-User, ClaudeBot, anthropic-ai, CCBot, Google-Extended, Applebot-Extended, PerplexityBot) and the severe_block flag.',
          ru: 'robots.txt, sitemap.xml, директива Sitemap:; правила для 8 AI-ботов (GPTBot, ChatGPT-User, ClaudeBot, anthropic-ai, CCBot, Google-Extended, Applebot-Extended, PerplexityBot) и флаг severe_block.',
          he: 'robots.txt, sitemap.xml, הנחיית Sitemap:; כללים ל-8 בוטי AI (GPTBot, ChatGPT-User, ClaudeBot, anthropic-ai, CCBot, Google-Extended, Applebot-Extended, PerplexityBot) ודגל severe_block.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'PageSpeed Insights',
          ru: 'PageSpeed Insights',
          he: 'PageSpeed Insights',
        } satisfies Localized,
        body: {
          en: '10 Lighthouse metrics × mobile and desktop: Performance, Accessibility, Best Practices, SEO, FCP, LCP, CLS, TBT, Speed Index, TTI. Plus TTFB on the origin.',
          ru: '10 метрик Lighthouse × mobile и desktop: Performance, Accessibility, Best Practices, SEO, FCP, LCP, CLS, TBT, Speed Index, TTI. Плюс TTFB на origin.',
          he: '10 מדדי Lighthouse × מובייל ודסקטופ: Performance, Accessibility, Best Practices, SEO, FCP, LCP, CLS, TBT, Speed Index, TTI. וגם TTFB ב-origin.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Per locale — UX, forms, SEO assets',
          ru: 'На каждой локали — UX, формы, SEO',
          he: 'לכל שפה — UX, טפסים, נכסי SEO',
        } satisfies Localized,
        body: {
          en: 'Diagnostic and Pro probe EN / RU / HE; Free probes the report language only. ~28 signals per locale: title, description, Open Graph, canonical, hreflang, favicon, headings, overflow-x at 375px, forms and anti-spam (Turnstile / reCAPTCHA / hCaptcha / honeypot), chat/messengers, axe-core WCAG 2.1 AA / IS 5568. Hebrew: RTL dir and heading alignment. Spelling: LanguageTool on EN and RU.',
          ru: 'Diagnostic и Pro снимают EN / RU / HE; Free — только язык отчёта. ~28 сигналов на локаль: title, description, Open Graph, canonical, hreflang, favicon, заголовки, overflow-x на 375px, формы и антиспам (Turnstile / reCAPTCHA / hCaptcha / honeypot), чат/мессенджеры, axe-core WCAG 2.1 AA / IS 5568. Иврит: RTL dir и выравнивание заголовков. Орфография: LanguageTool на EN и RU.',
          he: 'Diagnostic ו-Pro בודקים EN / RU / HE; Free — רק את שפת הדוח. ~28 אותות לכל שפה: title, description, Open Graph, canonical, hreflang, favicon, כותרות, overflow-x ב-375px, טפסים ואנטי-ספאם (Turnstile / reCAPTCHA / hCaptcha / honeypot), צ׳אט/מסרים, axe-core WCAG 2.1 AA / IS 5568. עברית: dir ל-RTL ויישור כותרות. איות: LanguageTool ב-EN ו-RU.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'AI Visibility',
          ru: 'AI Visibility',
          he: 'נראות AI',
        } satisfies Localized,
        body: {
          en: 'Seven scorecard criteria: GET /llms.txt, /.well-known/mcp, /api/mcp, /about; JSON-LD Organization/FAQ, rel=describedby, dataLayer and consent stub. The seven points feed the score — they are not the whole block.',
          ru: 'Семь критериев scorecard: GET /llms.txt, /.well-known/mcp, /api/mcp, /about; JSON-LD Organization/FAQ, rel=describedby, dataLayer и consent stub. Семь баллов входят в оценку — это не весь блок.',
          he: 'שבעה קריטריונים ל-scorecard: GET /llms.txt, /.well-known/mcp, /api/mcp, /about; JSON-LD Organization/FAQ, rel=describedby, dataLayer ו-consent stub. שבע הנקודות נכנסות לציון — זה לא כל הבלוק.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Agent Readiness Level 1',
          ru: 'Agent Readiness Level 1',
          he: 'Agent Readiness Level 1',
        } satisfies Localized,
        body: {
          en: 'Five checks reported separately: valid robots, agent sitemap, crawler rules, Content-Signal, markdown negotiation. The L1 score is not part of the 7 AI Visibility criteria and does not change the overall grade.',
          ru: 'Пять отдельных проверок: валидный robots, sitemap для агентов, правила ботов, Content-Signal, markdown negotiation. Балл L1 не входит в 7 критериев AI Visibility и не меняет итоговую оценку.',
          he: 'חמש בדיקות מדווחות בנפרד: robots תקין, sitemap לסוכנים, כללי בוטים, Content-Signal, העברת תוכן בפורמט Markdown (Content Negotiation). ציון L1 אינו חלק מ-7 קריטריוני AI Visibility ואינו משנה את הציון הכולל.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Funnel crawl',
          ru: 'Обход воронки',
          he: 'סריקת משפך המכירות',
        } satisfies Localized,
        body: {
          en: 'Candidates from sitemap and nav. Free crawls 1 URL (homepage); Diagnostic up to 5; Pro up to 10. Per page: HTTP, title, h1, forms (inline and after a CTA click), CTA, chat/WhatsApp, soft-404, lang, dir, word count. The row-by-row 60+ checklist is in Pro.',
          ru: 'Кандидаты из sitemap и навигации. Free снимает 1 URL (главная); Diagnostic — до 5; Pro — до 10. На каждую страницу: HTTP, title, h1, формы (встроенные и после клика по CTA), CTA, чат/WhatsApp, soft-404, lang, dir, объём текста. Построчный чеклист 60+ — в Pro.',
          he: 'מועמדים מ-sitemap ומהניווט. Free סורק כתובת אחת (דף הבית); Diagnostic — עד 5; Pro — עד 10. לכל עמוד: HTTP, title, h1, טפסים (משובצים ואחרי לחיצה על CTA), CTA, צ׳אט/WhatsApp, soft-404, lang, כיוון טקסט (dir: RTL/LTR), היקף טקסט. צ׳ק-ליסט 60+ שורה-שורה — ב-Pro.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Funnel review',
          ru: 'Funnel review',
          he: 'Funnel review',
        } satisfies Localized,
        body: {
          en: 'Pro only. After the funnel crawl, an AI review of the path to a lead — including forms that open in a modal, chat and messenger widgets, not only a form already in the page HTML. Short verdict, up to three gaps and the main recommendation on what to fix first — after top-3, before Lighthouse.',
          ru: 'Только Pro. После обхода воронки — AI-разбор пути к заявке: учитываются формы в модалке, чат и мессенджеры, а не только форма уже в HTML страницы. Короткий вердикт, до трёх пробелов и главная рекомендация: что исправить первым — после топ-3, до Lighthouse.',
          he: 'רק Pro. אחרי סריקת המשפך, ניתוח AI של הדרך לליד — כולל טפסים שנפתחים במודאל, צ׳אט וווידג׳טי מסנג׳ר, לא רק טופס שכבר ב-HTML. פסק דין קצר, עד שלושה פערים והמלצה מרכזית: מה לתקן קודם — אחרי הטופ-3 ולפני Lighthouse.',
        } satisfies Localized,
      },
    ],
    principlesTitle: {
      en: 'What makes this audit useful',
      ru: 'Чем полезен этот аудит',
      he: 'למה הביקורת הזו שימושית',
    } satisfies Localized,
    principles: [
      {
        title: {
          en: 'Business language, not jargon',
          ru: 'Язык бизнеса, не жаргон',
          he: 'שפת עסקים, לא ז׳רגון',
        } satisfies Localized,
        body: {
          en: 'We translate technical issues into lost leads, ad waste, and trust risks — so you know what to fix first.',
          ru: 'Переводим технические проблемы в потерянные заявки, слив рекламы и риски доверия — чтобы было ясно, что чинить в первую очередь.',
          he: 'מתרגמים בעיות טכניות לאובדן לידים, בזבוז תקציבי פרסום ופגיעה באמינות המותג — כדי לדעת מה לתקן קודם.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'AI Visibility, not fake “ChatGPT checks”',
          ru: 'AI Visibility, без ложных «проверок ChatGPT»',
          he: 'נראות AI, בלי “בדיקות ChatGPT” מזויפות',
        } satisfies Localized,
        body: {
          en: 'We do not claim live citations in ChatGPT. We check whether your site is technically ready for AI crawlers and assistants.',
          ru: 'Мы не обещаем «живые цитаты» из ChatGPT. Проверяем, готов ли сайт технически для AI-краулеров и ассистентов.',
          he: 'אנחנו לא טוענים לציטוטים חיים ב-ChatGPT. בודקים אם האתר מוכן טכנית לזחלני AI ולעוזרים.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Lead path, not only an inline form',
          ru: 'Путь к заявке, не только форма в HTML',
          he: 'דרך לליד, לא רק טופס ב-HTML',
        } satisfies Localized,
        body: {
          en: 'A CTA that opens a contact modal, plus WhatsApp / Telegram / chat, counts as a path to a lead. Funnel review does not treat a homepage without an inline form as “no capture” when those channels exist.',
          ru: 'Кнопка, которая открывает контактную модалку, плюс WhatsApp / Telegram / чат — это путь к заявке. Funnel review не считает главную «без захвата», если форма появляется по клику или есть виджет.',
          he: 'CTA שפותח מודאל יצירת קשר, יחד עם WhatsApp / Telegram / צ׳אט, נספר כדרך לליד. Funnel review לא מתייחס לדף הבית בלי טופס משובץ כ־“אין לכידה” כשהערוצים האלה קיימים.',
        } satisfies Localized,
      },
      {
        title: {
          en: 'Clear next steps',
          ru: 'Понятные следующие шаги',
          he: 'צעדים הבאים ברורים',
        } satisfies Localized,
        body: {
          en: 'Top-3 risks come with business impact. Diagnostic unlocks summary cards. The row-by-row 60+ checklist, Funnel review, fix plan, and AI Visibility details are in Pro.',
          ru: 'Топ-3 рисков — с влиянием на бизнес. Diagnostic открывает сводные карточки. Построчный чеклист 60+, Funnel review, план правок и детали AI Visibility — в Pro.',
          he: 'לשלושת הסיכונים העיקריים יש השפעה עסקית. Diagnostic פותח כרטיסי סיכום. צ׳ק-ליסט מפורט של מעל 60 בדיקות שורה-שורה, Funnel review, תוכנית תיקון ופרטי נראות AI — ב-Pro.',
        } satisfies Localized,
      },
    ],
  },
  pricing: {
    kicker: {
      en: 'Plans & pricing',
      ru: 'Тарифы и цены',
      he: 'חבילות ומחירים',
    } satisfies Localized,
    title: {
      en: 'Pick the right plan for you',
      ru: 'Выберите подходящий тариф',
      he: 'בחרו את החבילה המתאימה',
    } satisfies Localized,
    intro: {
      en: 'Start with a free preview: scorecard, top-3, and Lighthouse. Diagnostic unlocks summary cards and up to 5 funnel URLs. Pro opens the full 60+ checklist, Funnel review, and AI Visibility. Manual is scoped with an engineer — audit runs only after the call and payment.',
      ru: 'Начните с бесплатного превью: scorecard, топ-3 и Lighthouse. Diagnostic открывает сводные карточки и до 5 URL воронки. Pro — полный чеклист 60+, Funnel review и AI Visibility. Manual — с инженером: аудит только после созвона и оплаты.',
      he: 'התחילו בתצוגה מקדימה חינם: scorecard, טופ-3 ו-Lighthouse. Diagnostic פותח כרטיסי סיכום ועד 5 כתובות משפך. Pro — צ׳ק-ליסט 60+, Funnel review ונראות AI. Manual — עם מהנדס: הביקורת רק אחרי שיחה ותשלום.',
    } satisfies Localized,
    footnote: {
      en: 'Secure payment · Choose report language (RU / EN / HE)',
      ru: 'Безопасная оплата · Выбор языка отчёта (RU / EN / HE)',
      he: 'תשלום מאובטח · בחירת שפת הדוח (RU / EN / HE)',
    } satisfies Localized,
    agency: {
      en: 'Need an audit for 10+ domains or agency pricing?',
      ru: 'Нужен аудит для 10+ доменов или агентский тариф?',
      he: 'דרושה ביקורת עבור 10+ דומיינים או מחיר מיוחד לסוכנויות?',
    } satisfies Localized,
    agencyCta: {
      en: 'Contact us for an agency plan',
      ru: 'Связаться по агентскому тарифу',
      he: 'צרו קשר לחבילת סוכנות',
    } satisfies Localized,
    plans: staticAuditPricingPlans(),
  },
}

/** Mutable CMS / runtime shape for fetch/merge and client providers. */
/** The audit form's slice of the audit page — all the AI-audit landing needs in the browser. */
export type AuditFormPageContent = Pick<AuditPageContent, 'form'>

export type AuditPageContent = {
  slug: string
  title: Localized
  seoTitle: Localized
  metaDescription: Localized
  tabs: { audit: Localized; how: Localized; pricing: Localized }
  form: {
    heading: Localized
    intro: Localized
    introNote: Localized
    requiredNote: Localized
    website: Localized
    websitePlaceholder: Localized
    websiteInvalid: Localized
    websiteUnreachable?: Localized
    websitePlatform?: Localized
    auditLanguage: Localized
    auditLanguageOptions: { en: Localized; ru: Localized; he: Localized }
    submit: Localized
    success: Localized
  }
  how: {
    kicker: Localized
    heroTitle: Localized
    heroIntro: Localized
    stats: Localized[]
    stepsHeading: Localized
    steps: Array<{ label: Localized; title: Localized; body: Localized }>
    methodologyTitle: Localized
    weightNote: Localized
    methodologyIntro: Localized
    pillars: Array<{ weight: string; title: Localized; body: Localized }>
    categoriesTitle: Localized
    categoriesIntro: Localized
    categories: Array<{ title: Localized; body: Localized }>
    principlesTitle: Localized
    principles: Array<{ title: Localized; body: Localized }>
  }
  pricing: {
    kicker: Localized
    title: Localized
    intro: Localized
    footnote: Localized
    agency: Localized
    agencyCta: Localized
    plans: Array<{
      id: string
      badge: string | null
      name: Localized
      price: Localized
      priceCompare?: Localized
      priceNote?: Localized
      description?: Localized
      features: Localized[]
      cta: Localized
      ctaHref: string
      featured?: boolean
    }>
  }
  faq?: PageFaqBlock
}

