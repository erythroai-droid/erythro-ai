import type { BlogPost } from '@/lib/blogPosts'
import { blogUi, tBlog } from '@/lib/blogPosts'
import { DEFAULT_LOCALE, absoluteLocaleUrl, type SiteLocale } from '@/lib/localePath'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`
  return `${SITE_URL}${path}`
}

/**
 * Which URL version a schema describes (locale routes Phase 5). Defaults = EN URL, no other live
 * versions → the same output as before the phase.
 */
export type BlogSchemaUrlOptions = {
  /** Language of the page URL (`/ru/blog/…` → `ru`). */
  urlLocale?: SiteLocale
  /** Live language versions of this page (hreflang set); > 1 adds translation links. */
  liveLocales?: readonly SiteLocale[]
}

/** `https://erythro.ai/blog/{slug}` in `locale` (`/ru/blog/{slug}`). */
function postUrl(slug: string, locale: SiteLocale): string {
  return absoluteLocaleUrl(locale, `/blog/${slug}`, SITE_URL)
}

function blogUrl(locale: SiteLocale): string {
  return absoluteLocaleUrl(locale, '/blog', SITE_URL)
}

/** schema.org translation links between language versions (EN = original). */
function translationLinks(
  idOf: (locale: SiteLocale) => string,
  urlLocale: SiteLocale,
  liveLocales: readonly SiteLocale[],
): Record<string, unknown> {
  const others = liveLocales.filter((locale) => locale !== urlLocale)
  if (!others.length) return {}
  if (urlLocale === DEFAULT_LOCALE) {
    return { workTranslation: others.map((locale) => ({ '@id': idOf(locale) })) }
  }
  return liveLocales.includes(DEFAULT_LOCALE)
    ? { translationOfWork: { '@id': idOf(DEFAULT_LOCALE) } }
    : {}
}

/** BlogPosting + BreadcrumbList for a published post (SEO + AI citation). */
export function buildBlogPostingSchema(
  post: BlogPost,
  locale: string,
  { urlLocale = DEFAULT_LOCALE, liveLocales = [] }: BlogSchemaUrlOptions = {},
) {
  const title = tBlog(post.seoTitle, locale) || tBlog(post.title, locale)
  // Prefer SEO/excerpt only — do not import blogCms/Payload here (client-safe schema builders).
  const description = tBlog(post.seoDescription, locale) || tBlog(post.excerpt, locale)
  const url = postUrl(post.slug, urlLocale)
  const indexUrl = blogUrl(urlLocale)
  const image = post.cover?.src ? absoluteUrl(post.cover.src) : `${SITE_URL}/images/og-image.png`
  const datePublished = post.publishedAt || post.updatedAt || undefined
  const dateModified = post.updatedAt || post.publishedAt || undefined

  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    headline: title,
    description,
    image: [image],
    datePublished,
    dateModified,
    inLanguage: locale === 'ru' || locale === 'he' ? locale : 'en',
    isAccessibleForFree: true,
    keywords: post.tags.length ? post.tags.join(', ') : undefined,
    author: {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'Erythro.ai',
      url: SITE_URL,
    },
    publisher: {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'Erythro.ai',
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/logo.png`,
      },
    },
    isPartOf: {
      '@type': 'Blog',
      '@id': `${indexUrl}#blog`,
      name: 'Erythro.ai Blog',
      url: indexUrl,
    },
    ...translationLinks((code) => `${postUrl(post.slug, code)}#article`, urlLocale, liveLocales),
  }
}

const HOME_CRUMB: Record<SiteLocale, string> = { en: 'Home', ru: 'Главная', he: 'דף הבית' }

export function buildBlogBreadcrumbSchema(
  post: BlogPost,
  locale: string,
  { urlLocale = DEFAULT_LOCALE }: BlogSchemaUrlOptions = {},
) {
  const title = tBlog(post.title, locale)
  // EN keeps the historical English crumb names; RU/HE URLs name them in the page language.
  const crumbLocale: SiteLocale = urlLocale
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: HOME_CRUMB[crumbLocale],
        item: absoluteLocaleUrl(urlLocale, '/', SITE_URL),
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: crumbLocale === DEFAULT_LOCALE ? 'Blog' : tBlog(blogUi.indexTitle, crumbLocale),
        item: blogUrl(urlLocale),
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: title,
        item: postUrl(post.slug, urlLocale),
      },
    ],
  }
}

/**
 * `postLocale(slug)` — language of the URL to link a listed post with (`urlLocale` when that post
 * version is live, else EN). Default: every post in `urlLocale`.
 */
export function buildBlogIndexSchema(
  posts: BlogPost[],
  locale: string,
  {
    urlLocale = DEFAULT_LOCALE,
    liveLocales = [],
    postLocale,
  }: BlogSchemaUrlOptions & { postLocale?: (post: BlogPost) => SiteLocale } = {},
) {
  const url = blogUrl(urlLocale)
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${url}#blog`,
    name: 'Erythro.ai Blog',
    description:
      locale === 'ru'
        ? 'Статьи Erythro.ai про GEO, AI-видимость, CRO и инженерию.'
        : locale === 'he'
          ? 'מאמרי Erythro.ai על GEO, נראות AI, CRO והנדסה.'
          : 'GEO, AI visibility, CRO, and engineering articles from Erythro.ai.',
    url,
    // The EN index has always declared all three languages; a RU/HE index is one language.
    inLanguage: urlLocale === DEFAULT_LOCALE ? ['en', 'ru', 'he'] : urlLocale,
    publisher: { '@id': `${SITE_URL}/#organization` },
    ...translationLinks((code) => `${blogUrl(code)}#blog`, urlLocale, liveLocales),
    blogPost: posts.slice(0, 50).map((p) => {
      const href = postUrl(p.slug, postLocale ? postLocale(p) : urlLocale)
      return {
        '@type': 'BlogPosting',
        '@id': `${href}#article`,
        headline: tBlog(p.title, locale),
        url: href,
        datePublished: p.publishedAt || undefined,
        description: tBlog(p.excerpt, locale),
      }
    }),
  }
}
