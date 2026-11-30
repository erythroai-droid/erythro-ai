import type { SiteContent } from '@/lib/defaultContent'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

export const DEFAULT_ORGANIZATION_DESCRIPTION =
  'Digital agency building high-performance websites, custom brand identities, and AI automation.'

/** Permanent Facebook Page URL (vanity). Share / profile.php links normalize to this. */
export const FACEBOOK_CANONICAL = 'https://www.facebook.com/erythro.ai'

/**
 * Stable entity graph profiles. LinkedIn Company / Clutch / Crunchbase / Easy.co.il
 * stay out until Track E (company page) exists — do not invent URLs.
 */
export const CANONICAL_SAME_AS = [
  'https://github.com/erythroai-droid',
  'https://www.linkedin.com/in/erythro-ai',
  'https://www.instagram.com/erythro.ai/',
  'https://www.youtube.com/@ErythroAi',
  FACEBOOK_CANONICAL,
]

const FOUNDERS_SAME_AS = [
  'https://www.linkedin.com/in/erythro-ai',
  'https://github.com/erythroai-droid',
] as const

const KNOWS_ABOUT = [
  'Generative Engine Optimization (GEO)',
  'AI Website Audit',
  'Next.js Web Development',
  'AI Agents & Business Automation',
  'Conversion Rate Optimization (CRO)',
] as const

export type FaqSchemaItem = {
  question: Record<string, string>
  answer: Record<string, string>
  /** Extra sentences shown after the lead answer. Included in JSON-LD as plain text. */
  details?: Record<string, string[]>
}

function localeText(field: Record<string, string> | undefined, locale: string): string {
  if (!field) return ''
  return (field[locale] || field.en || '').trim()
}

function schemaLocale(locale: string): 'en' | 'ru' | 'he' {
  if (locale === 'ru' || locale === 'he') return locale
  return 'en'
}

/** Map ephemeral FB share / profile IDs and bare erythro.ai paths to the vanity URL. */
export function normalizeSameAsUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return trimmed
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    if (host === 'facebook.com' || host === 'fb.com' || host === 'm.facebook.com') {
      const path = parsed.pathname.replace(/\/+$/, '').toLowerCase()
      const isShare = path.startsWith('/share/')
      const isErythroVanity = path === '/erythro.ai'
      const isOurProfile =
        path === '/profile.php' && parsed.searchParams.get('id') === '61592990561120'
      if (isShare || isErythroVanity || isOurProfile) return FACEBOOK_CANONICAL
    }
  } catch {
    /* keep original */
  }
  return trimmed
}

export function buildOrganizationSchema(
  content: SiteContent,
  description: string = DEFAULT_ORGANIZATION_DESCRIPTION,
) {
  const site = content.siteSettings
  const sameAs = [
    ...CANONICAL_SAME_AS,
    site.facebook,
    site.telegram,
  ]
    .filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
    .map(normalizeSameAsUrl)
  const uniqueSameAs = Array.from(new Set(sameAs))

  return {
    '@type': 'Organization',
    additionalType: 'https://schema.org/ProfessionalService',
    '@id': `${SITE_URL}/#organization`,
    name: 'Erythro.ai',
    alternateName: [
      'Erythro AI',
      'Erythro Digital Agency',
      'Эритро.ай',
      'Эритро AI',
      'איריתרו',
      'איריתרו איי איי',
    ],
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    image: `${SITE_URL}/images/og-image.png`,
    description,
    email: (site.emailContacts || site.email).toLowerCase(),
    telephone: site.phone,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Eilat',
      addressCountry: 'IL',
    },
    areaServed: [
      { '@type': 'Country', name: 'Israel' },
      { '@type': 'City', name: 'Tel Aviv' },
      { '@type': 'City', name: 'Jerusalem' },
      { '@type': 'City', name: 'Haifa' },
      { '@type': 'City', name: 'Eilat' },
      { '@type': 'AdministrativeArea', name: 'Global' },
      { '@type': 'AdministrativeArea', name: 'CIS' },
      { '@type': 'Country', name: 'United States' },
    ],
    knowsAbout: [...KNOWS_ABOUT],
    knowsLanguage: ['en', 'ru', 'he'],
    inLanguage: ['en', 'ru', 'he'],
    sameAs: uniqueSameAs,
    founder: {
      '@type': 'Person',
      '@id': `${SITE_URL}/#founder`,
      name: 'Vadym Kovalenko',
      jobTitle: 'Founder & Lead Architect',
      url: 'https://www.linkedin.com/in/erythro-ai',
      sameAs: [...FOUNDERS_SAME_AS],
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer service',
        email: (site.emailContacts || site.email).toLowerCase(),
        telephone: site.phone,
        areaServed: 'IL',
        availableLanguage: ['English', 'Russian', 'Hebrew'],
      },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Erythro.ai Services',
      itemListElement: [
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'Web Development / Разработка сайтов / פיתוח אתרים',
            description:
              'High-performance Next.js 15 websites, modern CMS, and full responsiveness.',
          },
        },
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'Design & Branding / Дизайн и брендинг / עיצוב ומיתוג',
            description:
              'Distinctive visual identity, UI/UX design systems, and art direction.',
          },
        },
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'AI Automation / AI-автоматизация / אוטומציית בינה מלאכותית',
            description:
              'Autonomous AI agents, RAG workflows, and business process automation.',
          },
        },
      ],
    },
  }
}

export function buildWebSiteSchema(description: string = DEFAULT_ORGANIZATION_DESCRIPTION) {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: 'Erythro.ai',
    alternateName: ['Erythro AI', 'Эритро.ай', 'איריתרו'],
    description,
    publisher: { '@id': `${SITE_URL}/#organization` },
    inLanguage: ['en', 'ru', 'he'],
  }
}

export type WebPageSchemaInput = {
  /** Absolute URL of this language version (`https://erythro.ai/ru`). */
  url: string
  name: string
  description: string
  locale: string
  /**
   * Absolute URLs of the other live language versions, keyed by locale (hreflang set without
   * this page and `x-default`). EN links to its translations, RU/HE point back to EN.
   */
  translations?: Record<string, string>
}

/** `https://erythro.ai` → `https://erythro.ai/#webpage` (like `/#faq`), `…/ru` → `…/ru#webpage`. */
function webPageId(url: string): string {
  const clean = url.replace(/\/+$/, '')
  try {
    if (new URL(clean).pathname === '/') return `${clean}/#webpage`
  } catch {
    /* relative / malformed — fall through */
  }
  return `${clean}#webpage`
}

/**
 * WebPage node for one language version of a page: `inLanguage` = URL language, `url` = the
 * language URL. Links to the site/organization entities and to the other language versions
 * (`workTranslation` on EN, `translationOfWork` on RU/HE).
 */
export function buildWebPageSchema(input: WebPageSchemaInput) {
  const lang = schemaLocale(input.locale)
  const url = input.url.replace(/\/+$/, '') || SITE_URL
  const name = input.name.trim()
  if (!name) return null

  const others = Object.entries(input.translations ?? {}).filter(
    ([locale, href]) => locale !== lang && locale !== 'x-default' && Boolean(href),
  )
  const translationLinks: Record<string, unknown> = {}
  if (others.length) {
    if (lang === 'en') {
      translationLinks.workTranslation = others.map(([, href]) => ({ '@id': webPageId(href) }))
    } else {
      const en = others.find(([locale]) => locale === 'en')
      if (en) translationLinks.translationOfWork = { '@id': webPageId(en[1]) }
    }
  }

  return {
    '@type': 'WebPage',
    '@id': webPageId(url),
    url,
    name,
    description: input.description.trim(),
    inLanguage: lang,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#organization` },
    publisher: { '@id': `${SITE_URL}/#organization` },
    ...translationLinks,
  }
}

/** Plain-text answer for FAQPage: the lead, then any detail lines, in the page language. */
export function faqSchemaAnswerText(item: FaqSchemaItem, locale: string): string {
  const lead = localeText(item.answer, locale)
  const lang = schemaLocale(locale)
  const details = (item.details?.[lang] || item.details?.en || [])
    .map((line) => line.trim())
    .filter(Boolean)
  return [lead, ...details].filter(Boolean).join('\n')
}

/**
 * FAQPage for the language currently shown on the page.
 * `id` must match the URL of that page (`/#faq`, `/services/…#faq`, `/audit#faq`).
 */
export function buildFaqPageSchema(
  items: FaqSchemaItem[],
  locale: string = 'en',
  id: string = `${SITE_URL}/#faq`,
) {
  const lang = schemaLocale(locale)
  const mainEntity = items
    .map((item) => ({
      question: localeText(item.question, lang),
      answer: faqSchemaAnswerText(item, lang),
    }))
    .filter((row) => row.question && row.answer)
    .map((row) => ({
      '@type': 'Question',
      name: row.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: row.answer,
      },
    }))

  if (!mainEntity.length) return null

  return {
    '@type': 'FAQPage',
    '@id': id,
    inLanguage: lang,
    mainEntity,
  }
}

export type WebApplicationSchemaInput = {
  name: string
  description: string
  locale?: string
  /** Absolute page URL, e.g. https://erythro.ai/audit */
  url?: string
  /** Fragment id on that page, default `#app` */
  id?: string
  /** Override default /audit feature list (e.g. leak calculator LP). */
  featureList?: string[]
}

const DEFAULT_AUDIT_FEATURE_LIST = [
  'AI Search Visibility (ChatGPT, Claude, Perplexity)',
  'PageSpeed mobile & desktop',
  'CRO & UX friction',
  'SEO & security signals',
]

/**
 * Free interactive tool on /audit — pairs with FAQPage for rich-result eligibility.
 * price 0 ILS signals a free WebApplication offer.
 */
export function buildWebApplicationSchema(input: WebApplicationSchemaInput) {
  const lang = schemaLocale(input.locale || 'en')
  const url = (input.url || `${SITE_URL}/audit`).replace(/\/$/, '')
  const id = input.id || `${url}#app`
  const name = input.name.trim()
  const description = input.description.trim()
  if (!name || !description) return null

  const featureList =
    input.featureList && input.featureList.length > 0
      ? input.featureList
      : DEFAULT_AUDIT_FEATURE_LIST

  return {
    '@type': 'WebApplication',
    '@id': id,
    name,
    url,
    description,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript. Requires HTML5.',
    inLanguage: lang,
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'ILS',
      availability: 'https://schema.org/InStock',
    },
    featureList,
    provider: { '@id': `${SITE_URL}/#organization` },
    publisher: { '@id': `${SITE_URL}/#organization` },
  }
}
