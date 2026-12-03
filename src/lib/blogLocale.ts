/**
 * Blog in several URL languages — locale routes Phase 5 (docs/architecture/locale-url-routing.md §4).
 *
 * - A post exists under `/ru/blog/{slug}` / `/he/blog/{slug}` only with its own title + body in that
 *   language (plan §3.7). EN is always there (source language, unprefixed URL).
 * - Index + pagination per language: `/ru/blog` lists only RU posts, so RU may have fewer pages.
 * - Links inside a post (body Lexical + related links) follow the reader: site paths and absolute
 *   `erythro.ai` URLs → the URL language when that version is live (`routeHref`), the free-audit LP
 *   host → the UI language (`localizeLeakLpHref`, as related links already did).
 *
 * Isomorphic: no CMS / Next imports — used by server pages, client components, markdown, tests.
 */
import type { BlogPost } from '@/lib/blogPosts'
import { BLOG_PAGE_SIZE, blogIndexHref, blogPageCount } from '@/lib/blogPosts'
import { lexicalHasContent, lexicalToPlain } from '@/lib/lexical'
import { localizeLeakLpHref } from '@/lib/auditLp'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SiteLocale } from '@/lib/localePath'
import { liveLocalesForPath, routeHref } from '@/lib/localeRoutes'

export const BLOG_SECTION = '/blog'

/** Blog RSS: EN `/blog/rss.xml` (outside `[locale]`), RU/HE `/{locale}/blog/rss.xml` (`blogRss.ts`). */
export const BLOG_RSS_PATH = '/blog/rss.xml'

/**
 * Absolute feed URL in `locale` (`https://erythro.ai/blog/rss.xml`, `…/ru/blog/rss.xml`).
 * Built by hand: `localePath` never prefixes file paths (a dot in the last segment).
 */
export function blogRssUrl(locale: SiteLocale): string {
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai').replace(/\/+$/, '')
  return locale === DEFAULT_LOCALE ? `${origin}${BLOG_RSS_PATH}` : `${origin}/${locale}${BLOG_RSS_PATH}`
}

type PostCopy = Pick<BlogPost, 'title' | 'body'>

/**
 * EN + every language where the post has its own title and its own body text.
 * A legacy non-localized body is copied into every language by the CMS mapper — the same text
 * as EN does not count as a translation.
 */
export function blogPostLocales(post: PostCopy): SiteLocale[] {
  const enText = lexicalToPlain(post.body?.en)
  return SUPPORTED_LOCALES.filter((locale) => {
    if (locale === DEFAULT_LOCALE) return true
    const title = post.title?.[locale]
    const body = post.body?.[locale]
    if (typeof title !== 'string' || !title.trim()) return false
    if (!lexicalHasContent(body)) return false
    return lexicalToPlain(body) !== enText
  })
}

/** Posts listed on the `locale` index (EN: all). Order is kept. */
export function blogPostsForLocale<T extends PostCopy>(posts: readonly T[], locale: SiteLocale): T[] {
  if (locale === DEFAULT_LOCALE) return [...posts]
  return posts.filter((post) => blogPostLocales(post).includes(locale))
}

/** Index pages of the `locale` blog (page 1 = `/blog`). */
export function blogPageCountForLocale(
  posts: readonly PostCopy[],
  locale: SiteLocale,
  pageSize = BLOG_PAGE_SIZE,
): number {
  return blogPageCount(blogPostsForLocale(posts, locale).length, pageSize)
}

/** Live language versions of index page `page` (a language with fewer pages has no page N). */
export function blogIndexLiveLocales(posts: readonly PostCopy[], page: number): SiteLocale[] {
  return liveLocalesForPath(blogIndexHref(page)).filter(
    (locale) => page <= blogPageCountForLocale(posts, locale),
  )
}

/** Live language versions of a post page. */
export function blogPostLiveLocales(post: PostCopy & { slug: string }): SiteLocale[] {
  const translated = blogPostLocales(post)
  return liveLocalesForPath(`${BLOG_SECTION}/${post.slug}`).filter((locale) =>
    translated.includes(locale),
  )
}

const SITE_ORIGIN_RE = /^https?:\/\/(?:www\.)?erythro\.ai(?=[/?#]|$)/i

/**
 * Link from a post for a reader on a `urlLocale` page whose UI language is `uiLocale`:
 * - `https://ai-audit-en.erythro.ai/…` → the LP of the UI language
 * - `/portfolio`, `https://erythro.ai/contacts` → `/ru/…` when that version is live (absolute
 *   URLs stay absolute); EN readers get the href unchanged
 * - anything else (other hosts, `mailto:`, `#…`) unchanged
 */
export function localizeBlogHref(href: string, urlLocale: SiteLocale, uiLocale: string): string {
  const lp = localizeLeakLpHref(href, uiLocale)
  if (lp !== href) return lp
  if (urlLocale === DEFAULT_LOCALE) return href
  const site = SITE_ORIGIN_RE.exec(href)
  if (site) {
    const rest = href.slice(site[0].length) || '/'
    const path = rest.startsWith('/') ? rest : `/${rest}`
    const localized = routeHref(urlLocale, path)
    return localized === path ? href : `${site[0]}${localized}`
  }
  if (href.startsWith('/') && !href.startsWith('//')) return routeHref(urlLocale, href)
  return href
}

type LexicalNode = { type?: string; fields?: { url?: unknown }; children?: unknown[] }

/**
 * Copy of a Lexical doc with every link URL passed through `map` (unchanged subtrees are shared).
 * Covers `link` / `autolink` nodes with a `fields.url` (Payload custom links).
 */
export function mapLexicalLinks<T>(doc: T, map: (href: string) => string): T {
  const visit = (node: unknown): unknown => {
    if (!node || typeof node !== 'object') return node
    const n = node as LexicalNode
    let next: LexicalNode = n
    if ((n.type === 'link' || n.type === 'autolink') && typeof n.fields?.url === 'string') {
      const url = map(n.fields.url)
      if (url !== n.fields.url) next = { ...n, fields: { ...n.fields, url } }
    }
    if (Array.isArray(n.children)) {
      const children = n.children.map(visit)
      if (children.some((child, i) => child !== n.children![i])) next = { ...next, children }
    }
    return next
  }
  if (!doc || typeof doc !== 'object' || !('root' in doc)) return doc
  const root = visit((doc as { root: unknown }).root)
  return root === (doc as { root: unknown }).root ? doc : ({ ...doc, root } as T)
}
