export interface TranslationDict {
  [locale: string]: string
}

// 1. Navbar translations
const navHref = (path: string): TranslationDict => ({ en: path, ru: path, he: path })

export const navbar = {
  navItems: [
    {
      label: { en: 'CASE STUDIES', ru: 'КЕЙСЫ', he: 'מקרי מבחן' },
      description: {
        en: 'View our selected works',
        ru: 'Смотреть избранные работы',
        he: 'צפו בעבודות נבחרות',
      },
      href: navHref('#cases'),
      children: [] as Array<{ label: TranslationDict; href: TranslationDict }>,
    },
    {
      label: { en: 'SERVICES', ru: 'УСЛУГИ', he: 'שירותים' },
      description: {
        en: 'What we can build for you',
        ru: 'Что мы можем сделать для вас',
        he: 'מה נוכל לבנות בשבילכם',
      },
      href: navHref('#services'),
      children: [] as Array<{ label: TranslationDict; href: TranslationDict }>,
    },
    {
      label: { en: 'SOLUTIONS', ru: 'РЕШЕНИЯ', he: 'פתרונות' },
      description: {
        en: 'Ready-made packages',
        ru: 'Готовые пакеты решений',
        he: 'חבילות מוכנות',
      },
      href: navHref('#solutions'),
      children: [] as Array<{ label: TranslationDict; href: TranslationDict }>,
    },
    {
      label: { en: 'CONTACTS', ru: 'КОНТАКТЫ', he: 'יצירת קשר' },
      description: {
        en: 'Get in touch and find us',
        ru: 'Связаться с нами',
        he: 'צרו קשר ומצאו אותנו',
      },
      href: navHref('/contacts'),
      children: [] as Array<{ label: TranslationDict; href: TranslationDict }>,
    },
  ],
  ctaLabel: {
    en: "LET'S TALK...",
    ru: 'ОБСУДИТЬ...',
    he: 'בואו נדבר...',
  },
  /** Primary CTA target — #contact-modal opens the contact form. */
  ctaHref: '#contact-modal',
}

// 1b. Cookie consent banner translations
export const cookieConsent = {
  message: {
    en: 'We use essential cookies for language and site preferences. If you accept, we also load Google Analytics, Google Ads, Meta Pixel, LinkedIn Insight Tag, and Vercel Web Analytics to measure site usage and ad performance.',
    ru: 'Мы используем необходимые cookie для языка и настроек сайта. Если вы согласитесь, мы также подключим Google Analytics, Google Ads, Meta Pixel, LinkedIn Insight Tag и Vercel Web Analytics для измерения использования сайта и рекламы.',
    he: 'אנו משתמשים ב־Cookie חיוניים לשפה ולהעדפות האתר. אם תאשרו, נטען גם את Google Analytics, Google Ads, Meta Pixel, LinkedIn Insight Tag ו־Vercel Web Analytics כדי למדוד שימוש באתר וביצועי פרסום.',
  },
  /** One-line bar on narrow screens (full `message` stays in title + sm+). */
  messageCompact: {
    en: 'Essential cookies for prefs; analytics only if you accept.',
    ru: 'Нужные cookie для настроек; аналитика — только с согласия.',
    he: 'Cookie חיוניים להעדפות; אנליטיקה רק באישור.',
  },
  privacyLink: {
    en: 'Privacy Policy',
    ru: 'Конфиденциальность',
    he: 'מדיניות פרטיות',
  },
  accept: {
    en: 'Accept',
    ru: 'Принять',
    he: 'אישור',
  },
  manage: {
    en: 'Cookie Settings',
    ru: 'Настройки Cookie',
    he: 'הגדרות Cookie',
  },
  decline: {
    en: 'Decline',
    ru: 'Отклонить',
    he: 'דחייה',
  },
}

// 2. Hero translations
export const hero = {
  preHeading: {
    en: 'Precision AI Engineering',
    ru: 'ВЫСОКОТОЧНАЯ ИИ-ИНЖЕНЕРИЯ',
    he: 'הנדסת בינה מלאכותית מדויקת',
  },
  mainHeading: {
    en: 'ENGINEERING FUTURE',
    ru: 'ИНЖЕНЕРИЯ БУДУЩЕГО',
    he: 'הנדסת העתיד',
  },
  /** Rotating hero headline phrases (motion text). */
  motionHeadings: [
    {
      text: {
        en: 'ENGINEERING FUTURE',
        ru: 'ИНЖЕНЕРИЯ БУДУЩЕГО',
        he: 'הנדסת העתיד',
      },
      outline: {
        en: 'ENGINEERING FUTURE',
        ru: 'ИНЖЕНЕРИЯ БУДУЩЕГО',
        he: 'הנדסת העתיד',
      },
    },
    {
      text: {
        en: 'AI AUTOMATION',
        ru: 'AI-АВТОМАТИЗАЦИЯ',
        he: 'אוטומציית AI',
      },
      outline: {
        en: 'AI AUTOMATION',
        ru: 'AI-АВТОМАТИЗАЦИЯ',
        he: 'אוטומציית AI',
      },
    },
    {
      text: {
        en: 'SCALABLE SYSTEMS',
        ru: 'МАСШТАБИРУЕМЫЕ СИСТЕМЫ',
        he: 'מערכות מדרגיות',
      },
      outline: {
        en: 'SCALABLE SYSTEMS',
        ru: 'МАСШТАБИРУЕМЫЕ СИСТЕМЫ',
        he: 'מערכות מדרגיות',
      },
    },
    {
      text: {
        en: 'INTELLIGENT CODE',
        ru: 'ИНТЕЛЛЕКТУАЛЬНЫЙ КОД',
        he: 'קוד חכם',
      },
      outline: {
        en: 'INTELLIGENT CODE',
        ru: 'ИНТЕЛЛЕКТУАЛЬНЫЙ КОД',
        he: 'קוד חכם',
      },
    },
  ],
  subtext: {
    en: 'Bridging the gap between traditional mechanical engineering and cutting-edge machine intelligence for high-stakes business automation.',
    ru: 'Преодолеваем разрыв между традиционным машиностроением и передовым машинным интеллектом для автоматизации бизнеса в критически важных сферах.',
    he: 'גישור על הפער בין הנדסה מכנית מסורתית לבינה מלאכותית מתקדמת לאוטומציה עסקית בעלת סיכון גבוה.',
  },
  ctaFind: {
    en: 'FIND OUT MORE',
    ru: 'ПОДРОБНЕЕ',
    he: 'למידע נוסף',
  },
  /** Hero CTA — #contacts keeps legacy mobile/desktop scroll behaviour. */
  ctaHref: '#contacts',
}

// 3. Services translations
export interface ServiceItem {
  id: string
  /** URL slug for /services/[slug]; preferred over id → slug map when set via CMS. */
  slug?: string
  number: string
  title: Record<string, string>
  features: Record<string, string[]>
  image: string
  /** First-frame poster shown under video while it loads or if playback fails. */
  videoPoster?: string
  /** Accessible description for `videoPoster` / card image. */
  videoPosterAlt?: string
  /** Optional video URL. When set, the card plays this video instead of `image`. */
  video?: string
}

export const services = {
  sectionTitle: {
    en: 'SERVICES',
    ru: 'УСЛУГИ',
    he: 'שירותים',
  },
  sectionSubtitle: {
    en: 'From strategy to launch',
    ru: 'От стратегии до запуска',
    he: 'מאסטרטגיה להשקה',
  },
  startCTA: {
    en: 'GET STARTED',
    ru: 'НАЧАТЬ РАБОТУ',
    he: 'בואו נתחיל',
  },
  startCtaHref: '#contact-modal',
  priceLabel: {
    en: 'Starting from',
    ru: 'От',
    he: 'החל מ-',
  },
  items: [
    {
      id: '1',
      number: '01',
      title: {
        en: 'Design & Branding',
        ru: 'Дизайн и брендинг',
        he: 'עיצוב ומיתוג',
      },
      features: {
        en: [
          'Brand Identity / Presentations',
          'Banners',
          'Web design',
          'Motion design',
          'Graphic design',
        ],
        ru: [
          'Бренд-айдентика / Презентации',
          'Баннеры',
          'Веб-дизайн',
          'Моушн-дизайн',
          'Графический дизайн',
        ],
        he: [
          'זהות מותג / מצגות',
          'באנרים',
          'עיצוב אתרים',
          'עיצוב בתנועה',
          'עיצוב גרפי',
        ],
      },
      image: '/images/service_design_branding.webp',
      videoPoster: '/images/service_design_branding_poster.webp',
      videoPosterAlt: 'Design & Branding service poster',
    },
    {
      id: '2',
      number: '02',
      title: {
        en: 'Development',
        ru: 'Разработка',
        he: 'פיתוח',
      },
      features: {
        en: [
          'Custom front-end',
          'Responsive Layout',
          'Motion & UI Animation',
          'SEO Setup',
          'Easy Publishing',
        ],
        ru: [
          'Индивидуальный фронтенд',
          'Адаптивная верстка',
          'Моушн и анимация интерфейса',
          'Настройка SEO',
          'Легкая публикация',
        ],
        he: [
          'פרונטאנד בהתאמה אישית',
          'פריסה רספונסיבית',
          'אנימציית ממשק משתמש ומושן',
          'הגדרת SEO',
          'פרסום קל',
        ],
      },
      image: '/images/service_development.webp',
      videoPoster: '/images/service_development_poster.webp',
      videoPosterAlt: 'Development service poster',
    },
    {
      id: '3',
      number: '03',
      title: {
        en: 'Management',
        ru: 'Управление',
        he: 'ניהול',
      },
      features: {
        en: [
          'SEO optimization',
          'Custom back-end & Admin Panels',
          'DNS setup & launch',
          'Scalable Structure',
          'API Integrations',
          'CMS',
        ],
        ru: [
          'SEO-оптимизация',
          'Кастомный бэкенд и админ-панели',
          'Настройка DNS и запуск',
          'Масштабируемая структура',
          'Интеграция API',
          'CMS',
        ],
        he: [
          'אופטימיזציית SEO',
          'ממשק ניהול וצד אחורי מותאם אישית',
          'הגדרה והשקה של DNS',
          'מבנה בעל יכולת הרחבה',
          'אינטגרציית API',
          'מערכות ניהול תוכן CMS',
        ],
      },
      image: '/images/service_management.webp',
      videoPoster: '/images/service_management_poster.webp',
      videoPosterAlt: 'Enterprise Engineering service poster',
    },
    {
      id: '4',
      number: '04',
      title: {
        en: 'AI & Automation',
        ru: 'ИИ и автоматизация',
        he: 'בינה מלאכותית ואוטומציה',
      },
      features: {
        en: ['AI agents', 'Automation process', 'Chat bot', 'Voice assistance'],
        ru: ['ИИ-агенты', 'Автоматизация процессов', 'Чат-боты', 'Голосовые ассистенты'],
        he: ['סוכני AI', 'תהליכי אוטומציה', "צ'אטבוט", 'סיוע קולי'],
      },
      image: '/images/service_ai_automation.webp',
      videoPoster: '/images/service_ai_automation_poster.webp',
      videoPosterAlt: 'AI & Automation service poster',
    },
  ] as ServiceItem[],
}

// 4. Page & Showcase translations
export const page = {
  buttonShowcaseTitle: {
    en: 'Interactive Button Matrix',
    ru: 'Матрица интерактивных кнопок',
    he: 'מטריצת כפתורים אינטראקטיביים',
  },
  buttonShowcaseSubtitle: {
    en: 'Observe the micro-animations, pixel borders, and responsive RTL flipping in different states.',
    ru: 'Наблюдайте за микроанимациями, пиксельными рамками и адаптивным переворотом RTL в различных состояниях.',
    he: 'צפו במיקרו-אנימציות, גבולות פיקסלים והיפוך RTL רספונסיבי במצבים שונים.',
  },
  darkBgLabel: {
    en: 'On Dark Background (Coal/800)',
    ru: 'На темном фоне (Coal/800)',
    he: 'על רקע כהה (Coal/800)',
  },
  lightBgLabel: {
    en: 'On Light Background (Gold/200)',
    ru: 'На светлом фоне (Gold/200)',
    he: 'על רקע בהיר (Gold/200)',
  },
  ctaLabel: {
    en: "LET'S TALK...",
    ru: 'ОБСУДИТЬ...',
    he: 'בואו נדבר...',
  },
  moreLabel: {
    en: 'more',
    ru: 'подробнее',
    he: 'עוד',
  },
  getStartLabel: {
    en: 'GET STARTED',
    ru: 'НАЧАТЬ СЕЙЧАС',
    he: 'להתחיל עכשיו',
  },
  footerText: {
    en: '© 2026 Erythro.ai. All rights reserved. Orchestrated by autonomous agents.',
    ru: '© 2026 Erythro.ai. Все права защищены. Оркестровано автономными агентами.',
    he: '© 2026 Erythro.ai. כל הזכויות שמורות. מתוזמר על ידי סוכנים אוטונומיים.',
  },
}

// 5. Home AI Audit CTA (under Hero)
export const homeAiAudit = {
  sectionTitle: {
    en: 'AI AUDIT',
    ru: 'AI AUDIT',
    he: 'AI AUDIT',
  },
  sectionSubtitle: {
    en: 'commercial QA audit',
    ru: 'коммерческий QA-аудит',
    he: 'ביקורת QA מסחרית',
  },
  headlineMuted: {
    en: 'Your site looks great.',
    ru: 'Сайт выглядит хорошо.',
    he: 'האתר נראה מעולה.',
  },
  headlineEmph: {
    en: 'Does AI see you?',
    ru: 'AI вас видит?',
    he: 'AI רואה אתכם?',
  },
  body: {
    en: 'About half of Google searches end with an AI answer — and zero clicks to your site. ChatGPT, Perplexity, and AI Overviews cite who they can read. Our lab scores five commercial QA scales and shows where you are invisible.',
    ru: 'Около половины поисков в Google заканчиваются AI-ответом — без клика на сайт. ChatGPT, Perplexity и AI Overviews цитируют тех, кого могут прочитать. Лаборатория снимает пять шкал коммерческого QA и показывает, где вы невидимы.',
    he: 'כמחצית מחיפושי Google מסתיימים בתשובת AI — בלי קליק לאתר. ChatGPT, Perplexity ו-AI Overviews מצטטים את מי שהם יכולים לקרוא. המעבדה מודדת חמש סקאלות QA מסחריות ומראה איפה אתם בלתי נראים.',
  },
  bodyAccent: {
    en: 'ChatGPT, Perplexity, and AI Overviews',
    ru: 'ChatGPT, Perplexity и AI Overviews',
    he: 'ChatGPT, Perplexity ו-AI Overviews',
  },
  ctaLabel: {
    en: 'Run free audit',
    ru: 'Запустить бесплатный аудит',
    he: 'להריץ ביקורת חינם',
  },
  ctaHref: '/audit',
  ctaMicro: {
    en: 'Free · no card · 1 domain / 7 days',
    ru: 'Free · без карты · 1 домен / 7 дней',
    he: 'Free · ללא כרטיס · דומיין אחד / 7 ימים',
  },
  proofLabel: {
    en: 'Lab protocol',
    ru: 'Lab protocol',
    he: 'Lab protocol',
  },
  /** Problem → lab lead-magnet slides (right card carousel). */
  proofSlides: [
    {
      value: 50,
      suffix: {
        en: '%',
        ru: '%',
        he: '%',
      },
      support: {
        en: 'of Google searches end with AI summaries.',
        ru: 'поисков в Google заканчиваются AI-сводкой.',
        he: 'מחיפושי Google מסתיימים בסיכום AI.',
      },
      impact: {
        en: 'Zero clicks to your website.',
        ru: 'Ноль кликов на ваш сайт.',
        he: 'אפס קליקים לאתר שלכם.',
      },
      ask: {
        en: 'Do you know why?',
        ru: 'Знаете, почему?',
        he: 'אתם יודעים למה?',
      },
    },
    {
      value: 0,
      suffix: {
        en: '',
        ru: '',
        he: '',
      },
      support: {
        en: 'citations in ChatGPT if the crawler can’t read you.',
        ru: 'цитат в ChatGPT, если краулер вас не читает.',
        he: 'ציטוטים ב-ChatGPT אם הזחלן לא יכול לקרוא אתכם.',
      },
      impact: {
        en: 'Your competitor shows up instead.',
        ru: 'Вместо вас появляется конкурент.',
        he: 'במקומכם מופיע המתחרה.',
      },
      ask: {
        en: 'Are you invisible to AI?',
        ru: 'Вы невидимы для AI?',
        he: 'האם אתם בלתי נראים ל-AI?',
      },
    },
    {
      value: 5,
      suffix: {
        en: '',
        ru: '',
        he: '',
      },
      support: {
        en: 'commercial QA scales. One score 0–100.',
        ru: 'шкал коммерческого QA. Одна оценка 0–100.',
        he: 'סקאלות QA מסחריות. ציון אחד 0–100.',
      },
      impact: {
        en: 'Speed · Forms · SEO · Security · AI Visibility',
        ru: 'Speed · Forms · SEO · Security · AI Visibility',
        he: 'Speed · Forms · SEO · Security · AI Visibility',
      },
      ask: {
        en: 'What’s your score?',
        ru: 'Какой у вас балл?',
        he: 'מה הציון שלכם?',
      },
    },
  ],
  pricingKicker: {
    en: 'Plans & pricing',
    ru: 'Тарифы и цены',
    he: 'חבילות ומחירים',
  },
  pricingAll: {
    en: 'Compare all plans',
    ru: 'Сравнить все тарифы',
    he: 'להשוות את כל החבילות',
  },
}

// 5b. Case Studies translations
export const caseStudies = {
  preTitle: {
    en: 'CASE STUDIES',
    ru: 'КЕЙСЫ',
    he: 'מקרי מבחן',
  },
  subtitle: {
    en: 'We are building digital identities',
    ru: 'Мы создаем цифровую айдентику',
    he: 'אנחנו בונים זהויות דיגיטליות',
  },
  cardTitle: {
    en: 'Smarter solutions for your product',
    ru: 'Более умные решения для вашего продукта',
    he: 'פתרונות חכמים יותר עבור המוצר שלך',
  },
  cardCategory: {
    en: 'Business Solutions',
    ru: 'Бизнес-решения',
    he: 'פתרונות עסקיים',
  },
  cardDescription: {
    en: 'We develop high-performance architectures, neural pipelines, and premium digital systems designed to optimize and scale your business processes.',
    ru: 'Мы разрабатываем высокопроизводительные архитектуры, нейросети и премиальные цифровые системы для оптимизации и масштабирования ваших бизнес-процессов.',
    he: 'אנו מפתחים ארכיטקטורות בעלות ביצועים גבוהים, פייפליינים של רשתות נוירונים ומערכות AI ומערכות דיגיטליות יוקרתיות שנועדו לייעל ולהרחיב את התהליכים העסקיים שלך.',
  },
  cardCTA: {
    en: 'GET STARTED',
    ru: 'НАЧАТЬ РАБОТУ',
    he: 'להתחיל עכשיו',
  },
  cardCtaHref: '/portfolio',
  viewAllProjects: {
    en: 'View All Projects',
    ru: 'Смотреть все проекты',
    he: 'כל הפרויקטים',
  },
  viewAllHref: '/portfolio',
  // Prefer CMS/Blob uploads. Local paths and stale blob URLs break on Vercel.
  /** @deprecated Prefer `banners[]` — kept for one-slide fallback while CMS migrates. */
  video: '',
  /** @deprecated Prefer `banners[]`. */
  videoMobile: '',
  /** Homepage rotating video banners (desktop + optional mobile URL per slide). */
  banners: [] as Array<{ video: string; videoMobile?: string }>,
}

// 6. Solution Section translations
export interface SolutionFeature {
  label?: Record<string, string>
  value?: Record<string, string>
}

export type SolutionCurrency = 'ILS' | 'USD' | 'EUR'

export interface SolutionCardItem {
  id: string
  /** Currency code for price display. Default ILS (₪). */
  currency?: SolutionCurrency
  price: string
  pricePrefix?: Record<string, string>
  priceNote?: boolean
  originalPrice?: string
  title: Record<string, string>
  features: SolutionFeature[]
  disclaimer?: Record<string, string>
  featured?: boolean
  /** Optional plan CTA override; empty → /order/{id}. */
  ctaHref?: string
}

export const solutions = {
  sectionTitle: {
    en: 'SOLUTIONS',
    ru: 'РЕШЕНИЯ',
    he: 'פתרונות',
  },
  sectionSubtitle: {
    en: 'Clear pricing models for different types of collaboration',
    ru: 'Прозрачные модели ценообразования для разных форматов сотрудничества',
    he: 'מודלי תמחור ברורים לסוגים שונים של שיתוף פעולה',
  },
  ctaLabel: {
    en: 'Get started',
    ru: 'Начать сейчас',
    he: 'להתחיל עכשיו',
  },
  /** Empty = each plan uses its own ctaHref or /order/{id}. */
  ctaHref: '',
  cards: [
    {
      id: 'free-start',
      price: '0',
      title: {
        en: 'Free Start',
        ru: 'Бесплатный старт',
        he: 'התחלה חינם',
      },
      features: [
        {
          label: { en: 'Hosting:', ru: 'Хостинг:', he: 'אחסון:' },
          value: { en: '0₪', ru: '0₪', he: '₪0' },
        },
        {
          label: { en: 'Stack:', ru: 'Стек:', he: 'סטאק:' },
          value: {
            en: 'HTML+CSS+JS (static)',
            ru: 'HTML+CSS+JS (статика)',
            he: 'HTML+CSS+JS (סטטי)',
          },
        },
        {
          label: { en: 'Subscription:', ru: 'Подписка:', he: 'מנוי:' },
          value: { en: '199₪/mth', ru: '199₪/мес', he: '₪199/חודש' },
        },
      ],
    },
    {
      id: 'ai-smart-card',
      price: '7 000',
      title: {
        en: 'AI Smart Card',
        ru: 'AI-визитка',
        he: 'כרטיס חכם AI',
      },
      features: [
        {
          label: { en: 'Stack:', ru: 'Стек:', he: 'סטאק:' },
          value: {
            en: 'Next.js, TypeScript, Tailwind CSS',
            ru: 'Next.js, TypeScript, Tailwind CSS',
            he: 'Next.js, TypeScript, Tailwind CSS',
          },
        },
        {
          label: { en: 'CMS:', ru: 'CMS:', he: 'CMS:' },
          value: {
            en: 'Git-based (Decap/Tina) / Jamstack',
            ru: 'Git-based (Decap/Tina) / Jamstack',
            he: 'Git-based (Decap/Tina) / Jamstack',
          },
        },
        {
          label: { en: 'AI:', ru: 'AI:', he: 'AI:' },
          value: {
            en: 'AI Web Widget (FAQ chatbot without a vector database)',
            ru: 'AI Web Widget (FAQ-чат-бот без векторной базы данных)',
            he: 'ווידג׳ט AI (צ׳אטבוט FAQ ללא מסד נתונים וקטורי)',
          },
        },
        {
          label: { en: 'Subscription:', ru: 'Подписка:', he: 'מנוי:' },
          value: { en: '400₪/mth', ru: '400₪/мес', he: '₪400/חודש' },
        },
      ],
    },
    {
      id: 'business-automation',
      price: '14 999',
      priceNote: true,
      originalPrice: '18 000',
      featured: true,
      title: {
        en: 'Business Automation',
        ru: 'Бизнес-автоматизация',
        he: 'אוטומציה עסקית',
      },
      features: [
        {
          label: { en: 'Stack:', ru: 'Стек:', he: 'סטאק:' },
          value: {
            en: 'Next.js, Payload, PostgreSQL',
            ru: 'Next.js, Payload, PostgreSQL',
            he: 'Next.js, Payload, PostgreSQL',
          },
        },
        {
          label: { en: 'Automation:', ru: 'Автоматизация:', he: 'אוטומציה:' },
          value: {
            en: 'n8n (integration with your CRM, WhatsApp and newsletters)',
            ru: 'n8n (интеграция с CRM, WhatsApp и рассылками)',
            he: 'n8n (אינטגרציה עם CRM, WhatsApp וניוזלטרים)',
          },
        },
        {
          label: { en: 'Training:', ru: 'Обучение:', he: 'הדרכה:' },
          value: {
            en: 'Personal workshop for the team (2-3 hours)',
            ru: 'Персональный воркшоп для команды (2–3 часа)',
            he: 'סדנה אישית לצוות (2–3 שעות)',
          },
        },
        {
          label: { en: 'Subscription:', ru: 'Подписка:', he: 'מנוי:' },
          value: { en: '650₪/mth', ru: '650₪/мес', he: '₪650/חודש' },
        },
      ],
      disclaimer: {
        en: '* split into up to 12 payments',
        ru: '* возможна оплата в 12 платежей',
        he: '* אפשרות לתשלום ב-12 תשלומים',
      },
    },
    {
      id: 'enterprise-custom',
      price: '45 000',
      pricePrefix: { en: 'from', ru: 'от', he: 'מ-' },
      priceNote: true,
      title: {
        en: 'Enterprise: Custom',
        ru: 'Enterprise: Custom',
        he: 'Enterprise: Custom',
      },
      features: [
        {
          label: { en: 'Stack:', ru: 'Стек:', he: 'סטאק:' },
          value: {
            en: 'React, Java Spring Boot, Docker, custom AI agents',
            ru: 'React, Java Spring Boot, Docker, кастомные AI-агенты',
            he: 'React, Java Spring Boot, Docker, סוכני AI מותאמים',
          },
        },
        {
          label: { en: 'Support:', ru: 'Поддержка:', he: 'תמיכה:' },
          value: {
            en: '24/7 monitoring, DevOps, big data work',
            ru: 'мониторинг 24/7, DevOps, работа с big data',
            he: 'ניטור 24/7, DevOps, עבודה עם big data',
          },
        },
        {
          label: { en: 'Training:', ru: 'Обучение:', he: 'הדרכה:' },
          value: {
            en: 'Comprehensive implementation program.',
            ru: 'комплексная программа внедрения.',
            he: 'תוכנית הטמעה מקיפה.',
          },
        },
        {
          label: { en: 'Subscription:', ru: 'Подписка:', he: 'מנוי:' },
          value: { en: '2500₪/mth', ru: '2500₪/мес', he: '₪2500/חודש' },
        },
      ],
      disclaimer: {
        en: '* split into up to 12 payments',
        ru: '* возможна оплата в 12 платежей',
        he: '* אפשרות לתשלום ב-12 תשלומים',
      },
    },
  ] as SolutionCardItem[],
}

// 7. FAQ Section translations
export interface FAQItem {
  question: Record<string, string>
  /** Plain-text fallback / SEO; CMS rich answers live in `answerRich`. */
  answer: Record<string, string>
  /** Lexical JSON per locale from Payload (optional until CMS is populated). */
  answerRich?: Record<string, unknown>
}

export const faq = {
  sectionTitle: {
    en: 'FAQ',
    ru: 'ВОПРОСЫ И ОТВЕТЫ',
    he: 'שאלות נפוצות',
  },
  sectionSubtitle: {
    en: 'Quick answers to the questions we get most often before a project starts.',
    ru: 'Коротко отвечаем на частые вопросы перед стартом проекта.',
    he: 'תשובות קצרות לשאלות הנפוצות לפני תחילת פרויקט.',
  },
  items: [
    {
      question: {
        en: 'How long does it take to launch a project?',
        ru: 'Сколько времени занимает запуск проекта?',
        he: 'כמה זמן לוקח להשיק פרויקט?',
      },
      answer: {
        en: 'Timeline depends on scope: a landing page usually takes a few weeks, while a CMS site with integrations and motion needs more time. After the brief, we provide a clear roadmap and milestones.',
        ru: 'Срок зависит от задачи: лендинг обычно занимает несколько недель, а сайт с CMS, интеграциями и анимацией требует больше времени. После брифа мы даем понятный план и этапы.',
        he: 'משך העבודה תלוי בהיקף: דף נחיתה לוקח בדרך כלל כמה שבועות, ואתר עם CMS, אינטגרציות ואנימציות דורש יותר זמן. אחרי הבריף אנחנו נותנים תוכנית עבודה ברורה ושלבים מסודרים.',
      },
    },
    {
      question: {
        en: 'Do you only handle design, or can you deliver everything end-to-end?',
        ru: 'Работаете ли вы только с дизайном, или можете сделать все под ключ?',
        he: 'אתם עובדים רק על עיצוב או גם על ביצוע מלא?',
      },
      answer: {
        en: 'We can cover the full cycle: strategy, design, development, CMS, baseline SEO, motion, and launch. When needed, we also add branding, AI automation, and ongoing support.',
        ru: 'Мы можем закрыть весь цикл: стратегия, дизайн, разработка, CMS, базовое SEO, анимации и запуск. При необходимости подключаем брендинг, AI-автоматизацию и дальнейшую поддержку.',
        he: 'אנחנו יכולים ללוות את כל התהליך: אסטרטגיה, עיצוב, פיתוח, CMS, SEO בסיסי, אנימציות והשקה. לפי הצורך נוסיף גם מיתוג, אוטומציה מבוססת AI ותמיכה בהמשך.',
      },
    },
    {
      question: {
        en: 'Will we be able to edit the content ourselves later?',
        ru: 'Можно ли потом самостоятельно редактировать контент?',
        he: 'אפשר לערוך את התוכן לבד אחר כך?',
      },
      answer: {
        en: 'Yes. We build editor-friendly structure and admin tooling, so your team can update copy, imagery, case studies, services, and SEO fields without a developer.',
        ru: 'Да. Мы закладываем editor-friendly структуру и админку, чтобы вы могли менять тексты, изображения, кейсы, услуги и SEO-поля без разработчика.',
        he: 'כן. אנחנו בונים מבנה אדיטורי נוח וממשק ניהול שמאפשר לעדכן טקסטים, תמונות, עבודות, שירותים ושדות SEO בלי לפנות למפתח.',
      },
    },
    {
      question: {
        en: 'Do you take AI and automation projects too?',
        ru: 'Берете ли вы проекты с AI и автоматизацией?',
        he: 'אתם עושים גם פרויקטים עם AI ואוטומציה?',
      },
      answer: {
        en: 'Yes. In addition to websites, we build AI agents, n8n automations, CRM-connected flows, chat, and voice experiences when they create real business value.',
        ru: 'Да. Мы делаем не только сайты, но и AI-агентов, n8n-автоматизацию, формы, CRM-связки, чат- и voice-сценарии, если это полезно для бизнеса.',
        he: 'כן. מעבר לאתרים, אנחנו בונים סוכני AI, אוטומציות n8n, חיבורים ל-CRM, תהליכי צ׳אט ו-voice כאשר זה תורם ישירות לעסק.',
      },
    },
  ] as FAQItem[],
}

// 8. Footer translations
export const footer = {
  ctaHeadingLine1: {
    en: 'You have a project idea?',
    ru: 'Есть идея для проекта?',
    he: 'יש לך רעיון לפרויקט?',
  },
  ctaHeadingLine2: {
    en: "Let's talk about it!",
    ru: 'Давайте обсудим!',
    he: 'בואו נדבר על זה!',
  },
  ctaButton: {
    en: 'Get started',
    ru: 'Начать сейчас',
    he: 'להתחיל עכשיו',
  },
  ctaHref: '#contact-modal',
  companyTitle: {
    en: 'Company',
    ru: 'Компания',
    he: 'חברה',
  },
  companyLinks: [
    {
      href: '#cases',
      label: { en: 'case studies', ru: 'кейсы', he: 'מקרי מבחן' },
    },
    {
      href: '#services',
      label: { en: 'services', ru: 'услуги', he: 'שירותים' },
    },
    {
      href: '#solutions',
      label: { en: 'solutions', ru: 'решения', he: 'פתרונות' },
    },
    {
      href: '/blog',
      label: { en: 'blog', ru: 'блог', he: 'בלוג' },
    },
  ],
  contactTitle: {
    en: 'Contact Info',
    ru: 'Контакты',
    he: 'פרטי קשר',
  },
  emailLabel: {
    en: 'email:',
    ru: 'email:',
    he: 'אימייל:',
  },
  phoneLabel: {
    en: 'phone:',
    ru: 'телефон:',
    he: 'טלפון:',
  },
  locationLabel: {
    en: 'Location:',
    ru: 'Адрес:',
    he: 'מיקום:',
  },
  locationValue: {
    en: ' Eilat, Israel',
    ru: ' Эйлат, Израиль',
    he: ' אילת, ישראל',
  },
  copyright: {
    en: 'Copyright © 2026. All rights reserved',
    ru: 'Copyright © 2026. Все права защищены',
    he: 'Copyright © 2026. כל הזכויות שמורות',
  },
  purchaseTermsNotice: {
    en: 'Kovalenko Vadym (קובלנקו ודים), Osek Patur · Eilat, Israel. Erythro.ai, Eilat, Israel. A purchase on this site is a digital service for customers aged 18 or older. Delivery is by email, usually within a few business days, and nothing is shipped. You may cancel before the report is sent by writing to us. After it is sent, cancellation and any refund follow the Consumer Protection Law where it applies. Erythro.ai and its representatives are not liable for direct or indirect damage from use of a product bought on this site, except liability that Israeli law does not allow to be excluded.',
    ru: 'Коваленко Вадим (קובלנקו ודים), Osek Patur · Эйлат, Израиль. Erythro.ai, Эйлат, Израиль. Покупка на этом сайте — цифровая услуга для покупателей от 18 лет. Доставка по email, обычно в течение нескольких рабочих дней, без физической отправки. Отменить заказ можно до отправки отчёта, написав нам. После отправки отмена и возврат идут по Закону о защите прав потребителей, где он применяется. Erythro.ai и его представители не отвечают за прямой или косвенный ущерб от использования купленного на сайте продукта, кроме ответственности, которую израильское право не позволяет исключить.',
    he: 'קובלנקו ודים (Kovalenko Vadym), עוסק פטור · אילת, ישראל. Erythro.ai, אילת, ישראל. רכישה באתר זה היא שירות דיגיטלי ללקוחות בני 18 ומעלה. האספקה נעשית בדוא״ל, בדרך כלל בתוך כמה ימי עסקים, ואין משלוח פיזי. ניתן לבטל את העסקה לפני שליחת הדוח בפנייה אלינו. לאחר השליחה, ביטול והחזר כפופים לחוק הגנת הצרכן ככל שהוא חל. Erythro.ai ונציגיו אינם אחראים לנזק ישיר או עקיף הנובע משימוש במוצר שנרכש באתר, למעט אחריות שהדין הישראלי אינו מתיר לשלול.',
  },
  legalLinks: [
    {
      id: 'privacy',
      href: '/privacy',
      label: { en: 'Privacy', ru: 'Конфиденциальность', he: 'פרטיות' },
    },
    {
      id: 'terms',
      href: '/terms',
      label: {
        en: 'Terms & conditions',
        ru: 'Условия использования',
        he: 'תנאים והגבלות',
      },
    },
    {
      id: 'accessibility',
      href: '/accessibility',
      label: { en: 'Accessibility', ru: 'Доступность', he: 'נגישות' },
    },
  ],
}

// 8. Let's Talk Section translations
export const letsTalk = {
  heading: {
    en: 'Your business works more efficiently when processes run automatically',
    ru: 'Ваш бизнес работает эффективнее, когда процессы выполняются автоматически',
    he: 'העסק שלך עובד בצורה יעילה יותר כאשר תהליכים רצים אוטומטית',
  },
  subheadingPrefix: {
    en: 'We implement AI agents and automation based on',
    ru: 'Мы внедряем ИИ-агентов и автоматизацию на базе',
    he: 'אנו מטמיעים סוכני AI ואוטומציה המבוססים על',
  },
}

export const contactForm = {
  title: {
    en: "Leave a message and we'll get in touch",
    ru: 'Оставьте сообщение и мы свяжемся с вами',
    he: 'השאירו הודעה ואנו ניצור איתכם קשר',
  },
  name: {
    en: 'Name',
    ru: 'Имя',
    he: 'שם',
  },
  email: {
    en: 'Email',
    ru: 'Email',
    he: 'אימייל',
  },
  phone: {
    en: 'Phone',
    ru: 'Телефон',
    he: 'טלפון',
  },
  countryCode: {
    en: 'Country code',
    ru: 'Код страны',
    he: 'קידומת מדינה',
  },
  searchCountry: {
    en: 'Search country or code',
    ru: 'Страна или код',
    he: 'חיפוש מדינה או קידומת',
  },
  phoneInvalid: {
    en: 'Enter a valid phone number with country code',
    ru: 'Введите номер с кодом страны',
    he: 'נא להזין מספר טלפון עם קידומת מדינה',
  },
  message: {
    en: 'Message',
    ru: 'Сообщение',
    he: 'הודעה',
  },
  fieldRequired: {
    en: 'This field is required',
    ru: 'Обязательное поле',
    he: 'שדה חובה',
  },
  emailInvalid: {
    en: 'Enter a valid email address',
    ru: 'Введите корректный email',
    he: 'נא להזין כתובת אימייל תקינה',
  },
  submit: {
    en: 'Send',
    ru: 'Отправить',
    he: 'שליחה',
  },
  sending: {
    en: 'Sending…',
    ru: 'Отправка…',
    he: 'שולח…',
  },
  success: {
    en: "Thank you! We'll get back to you shortly.",
    ru: 'Спасибо! Мы свяжемся с вами в ближайшее время.',
    he: 'תודה! ניצור איתכם קשר בהקדם.',
  },
  error: {
    en: 'Something went wrong. Please try again.',
    ru: 'Не удалось отправить. Попробуйте ещё раз.',
    he: 'אירעה שגיאה. אנא נסו שוב.',
  },
  paymentUnavailable: {
    en: 'Payment is temporarily unavailable. Please try again in a few minutes.',
    ru: 'Оплата временно недоступна. Попробуйте ещё раз через несколько минут.',
    he: 'התשלום אינו זמין זמנית. נסו שוב בעוד כמה דקות.',
  },
  paymentName: {
    en: 'Enter your first and last name. Grow needs both.',
    ru: 'Укажите имя и фамилию. Grow принимает оба.',
    he: 'יש להזין שם פרטי ושם משפחה. Grow דורש את שניהם.',
  },
  paymentPhone: {
    en: 'Grow accepts an Israeli mobile number (05…).',
    ru: 'Grow принимает израильский мобильный номер (05…).',
    he: 'Grow מקבל מספר נייד ישראלי (05…).',
  },
  termsJoiner: {
    en: ' and the ',
    ru: ' и ',
    he: ' ',
  },
  termsLink: {
    en: 'Terms & conditions',
    ru: 'Условиями использования',
    he: 'ולתנאי השימוש',
  },
  rateLimited: {
    en: 'Too many requests. Please wait a minute and try again.',
    ru: 'Слишком много попыток. Подождите минуту и попробуйте снова.',
    he: 'יותר מדי בקשות. המתינו דקה ונסו שוב.',
  },
  captchaFailed: {
    en: 'Verification failed. Please try again.',
    ru: 'Не удалось пройти проверку. Попробуйте ещё раз.',
    he: 'האימות נכשל. נסו שוב.',
  },
  ackSubject: {
    en: 'We received your request — Erythro.ai',
    ru: 'Заявка принята — Erythro.ai',
    he: 'הפנייה התקבלה — Erythro.ai',
  },
  ackHello: {
    en: 'Hello, {name}.',
    ru: 'Здравствуйте, {name}.',
    he: 'שלום, {name}.',
  },
  ackHelloAnon: {
    en: 'Hello,',
    ru: 'Здравствуйте!',
    he: 'שלום,',
  },
  ackBody: {
    en: 'Thank you — we received your request. Our team is reviewing it and will get back to you shortly.',
    ru: 'Спасибо, заявка принята. Мы получили ваше обращение и свяжемся с вами в ближайшее время.',
    he: 'תודה, הפנייה התקבלה. הצוות שלנו בודק אותה ונחזור אליכם בהקדם.',
  },
  ackTicket: {
    en: 'Your request number is #{id}.',
    ru: 'Номер вашей заявки #{id}.',
    he: 'מספר הפנייה שלכם #{id}.',
  },
  ackSignoff: {
    en: 'Best regards,',
    ru: 'С уважением,',
    he: 'בברכה,',
  },
  close: {
    en: 'Close',
    ru: 'Закрыть',
    he: 'סגירה',
  },
  /** Combined trust + Art. 11 purpose (one block above consent) */
  privacyBlock: {
    en: 'Your data is protected. We do not share contacts with third parties. Providing details is voluntary. We use them only to handle your inquiry and reply about the project.',
    ru: 'Ваши данные защищены. Мы не передаём контакты третьим лицам. Данные указываются добровольно. Мы используем их только для обработки обращения и ответа по проекту.',
    he: 'המידע שלכם מוגן. איננו מעבירים פרטי קשר לצדדים שלישיים. מסירת הפרטים היא וולונטרית. אנו משתמשים בהם רק לטיפול בפנייה ולמענה בנוגע לפרויקט.',
  },
  /** @deprecated use privacyBlock */
  notice: {
    en: 'Providing details is voluntary. We use them only to handle your inquiry and reply about the project.',
    ru: 'Данные указываются добровольно. Мы используем их только для обработки обращения и ответа по проекту.',
    he: 'מסירת הפרטים היא וולונטרית. אנו משתמשים בהם רק לטיפול בפנייה ולמענה בנוגע לפרויקט.',
  },
  consentPrefix: {
    en: 'I agree to the',
    ru: 'Согласен(на) с',
    he: 'אני מסכים/ה',
  },
  privacyLink: {
    en: 'Privacy Policy',
    ru: 'Политикой конфиденциальности',
    he: 'למדיניות הפרטיות',
  },
  /** Nominative title if needed outside consent */
  privacyPolicy: {
    en: 'Privacy Policy',
    ru: 'Политика конфиденциальности',
    he: 'מדיניות הפרטיות',
  },
  consentSuffix: {
    en: 'and to processing my personal data.',
    ru: 'и обработкой персональных данных.',
    he: 'ולעיבוד המידע האישי שלי.',
  },
  consentRequired: {
    en: 'Please confirm your consent to continue.',
    ru: 'Подтвердите согласие, чтобы продолжить.',
    he: 'יש לאשר הסכמה כדי להמשיך.',
  },
}

export const accessibility = {
  title: {
    en: 'Accessibility Controls',
    ru: 'Настройки доступности',
    he: 'הגדרות נגישות',
  },
  reset: {
    en: 'Reset Settings',
    ru: 'Сбросить настройки',
    he: 'איפוס הגדרות',
  },
  poweredBy: {
    en: 'Powered by Erythro.ai',
    ru: 'Создано на Erythro.ai',
    he: 'מופעל על ידי Erythro.ai',
  },
  statementLink: {
    en: 'Accessibility Statement',
    ru: 'Заявление о доступности',
    he: 'הצהרת נגישות',
  },
  closeLabel: {
    en: 'Close accessibility panel',
    ru: 'Закрыть панель доступности',
    he: 'סגירת חלונית הנגישות',
  },
  biggerText: {
    en: 'Bigger Text',
    ru: 'Крупный шрифт',
    he: 'גופן גדול',
  },
  dyslexia: {
    en: 'Dyslexia Friendly',
    ru: 'Для дислексиков',
    he: 'מותאם לדיסלקציה',
  },
  contrast: {
    en: 'High Contrast',
    ru: 'Высокий контраст',
    he: 'ניגודיות גבוהה',
  },
  monochrome: {
    en: 'Monochrome',
    ru: 'Монохромный режим',
    he: 'מונוכרום',
  },
  highlightLinks: {
    en: 'Highlight Links',
    ru: 'Подсветка ссылок',
    he: 'הדגשת קישורים',
  },
  pauseAnimations: {
    en: 'Pause Animations',
    ru: 'Отключить анимации',
    he: 'חסימת אנימציות',
  },
  spacing: {
    en: 'Text Spacing',
    ru: 'Интервал текста',
    he: 'מרווח טקסט',
  },
  cursor: {
    en: 'Big Cursor',
    ru: 'Крупный курсор',
    he: 'סמן גדול',
  },
  keyboardNavigation: {
    en: 'Keyboard Navigation',
    ru: 'Навигация с клавиатуры',
    he: 'ניווט במקלדת',
  },
  screenReader: {
    en: 'Screen Reader',
    ru: 'Экранный диктор',
    he: 'קורא מסך',
  },
  screenReaderEnabled: {
    en: 'Screen reader mode enabled. Click or focus text on the page to hear it read aloud.',
    ru: 'Режим экранного диктора включён. Нажмите или сфокусируйте текст на странице, чтобы услышать озвучку.',
    he: 'מצב קורא מסך הופעל. לחצו או התמקדו בטקסט בעמוד כדי לשמוע הקראה.',
  },
  screenReaderAiAudit: {
    en: 'AI Audit section',
    ru: 'Раздел AI Audit',
    he: 'אזור ביקורת AI',
  },
  screenReaderServices: {
    en: 'Services section',
    ru: 'Раздел услуг',
    he: 'אזור שירותים',
  },
  screenReaderSolutions: {
    en: 'Solutions section',
    ru: 'Раздел решений',
    he: 'אזור פתרונות',
  },
  screenReaderContacts: {
    en: 'Contact section',
    ru: 'Раздел контактов',
    he: 'אזור יצירת קשר',
  },
  screenReaderFooter: {
    en: 'Footer',
    ru: 'Подвал сайта',
    he: 'כותרת תחתונה',
  },
  screenReaderPortfolio: {
    en: 'Portfolio section',
    ru: 'Раздел портфолио',
    he: 'אזור תיק עבודות',
  },
  screenReaderProjects: {
    en: 'Projects list',
    ru: 'Список проектов',
    he: 'רשימת פרויקטים',
  },
  screenReaderDetails: {
    en: 'Details section',
    ru: 'Раздел деталей',
    he: 'אזור פרטים',
  },
  screenReaderDescription: {
    en: 'Description section',
    ru: 'Раздел описания',
    he: 'אזור תיאור',
  },
  screenReaderOrder: {
    en: 'Order section',
    ru: 'Раздел заказа',
    he: 'אזור הזמנה',
  },
  screenReaderSummary: {
    en: 'Summary section',
    ru: 'Раздел итогов',
    he: 'אזור סיכום',
  },
}
