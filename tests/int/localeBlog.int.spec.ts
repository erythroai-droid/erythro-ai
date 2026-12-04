/**
 * Locale URL routing — Phase 5: blog in RU/HE (posts + pagination per language, §3.7).
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 5».
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BlogPost } from '@/lib/blogPosts'
import { lexicalFromText } from '@/lib/lexical'

function post(slug: string, locales: string[], extra: Partial<BlogPost> = {}): BlogPost {
  return {
    id: slug,
    slug,
    status: 'published',
    publishedAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-02T00:00:00.000Z',
    title: Object.fromEntries(locales.map((l) => [l, `Title ${slug} ${l}`])),
    excerpt: Object.fromEntries(locales.map((l) => [l, `Excerpt ${slug} ${l}`])),
    body: Object.fromEntries(locales.map((l) => [l, lexicalFromText(`Body ${slug} ${l}`)])),
    tags: ['geo'],
    relatedLinks: [],
    ...extra,
  }
}

// EN 8 posts (2 pages of 6) · HE 7 (2 pages) · RU 6 (1 page).
const FULL = Array.from({ length: 6 }, (_, i) => post(`full-${i + 1}`, ['en', 'ru', 'he']))
const HALF = post('half', ['en', 'he'], {
  relatedLinks: [
    { label: { en: 'Portfolio', he: 'תיק עבודות' }, href: '/portfolio' },
    { label: { en: 'Audit', he: 'אודיט' }, href: 'https://ai-audit-en.erythro.ai/' },
  ],
})
// Legacy non-localized post: the CMS mapper copies the same title/body into every language.
const legacyBody = lexicalFromText('Legacy body')
const LEGACY = post('legacy', ['en'], {
  title: { en: 'Legacy', ru: 'Legacy', he: 'Legacy' },
  body: { en: legacyBody, ru: legacyBody, he: legacyBody },
})
const POSTS = [...FULL, HALF, LEGACY]

vi.mock('@/lib/blogCms', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/blogCms')>()
  return {
    ...actual,
    getCachedPublishedBlogPosts: async () => POSTS,
    getBlogPostBySlug: async (slug: string) => POSTS.find((p) => p.slug === slug),
    getAllPublishedBlogSlugs: async () => POSTS.map((p) => p.slug),
  }
})

const {
  blogIndexLiveLocales,
  blogPageCountForLocale,
  blogPostLiveLocales,
  blogPostLocales,
  blogPostsForLocale,
  blogRssUrl,
  localizeBlogHref,
  mapLexicalLinks,
} = await import('@/lib/blogLocale')
const { liveLocalesForPath, localeProxyDecision, localeSwitchTarget } = await import(
  '@/lib/localeRoutes'
)
const { buildBlogBreadcrumbSchema, buildBlogIndexSchema, buildBlogPostingSchema } = await import(
  '@/lib/blogSchema'
)
const { blogIndexMetadata } = await import('@/lib/blogMetadata')
const { withLocaleVersions } = await import('@/app/sitemap')
const { generateMarkdownForRoute } = await import('@/lib/markdownNegotiation')
const { buildLlmsTxt } = await import('@/lib/llmsTxt')

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
afterEach(() => setFlag(prevBaked))

describe('routing', () => {
  it('flag on: index, pages, posts and the RSS feed pass the proxy in RU/HE', () => {
    setFlag('ru,he')
    for (const path of ['/blog', '/blog/page/2', '/blog/full-1']) {
      expect(liveLocalesForPath(path)).toEqual(['en', 'ru', 'he'])
      expect(localeProxyDecision(`/ru${path}`)).toEqual({ type: 'pass' })
      expect(localeProxyDecision(`/he${path}`)).toEqual({ type: 'pass' })
    }
    expect(localeProxyDecision('/ru/blog/rss.xml')).toEqual({ type: 'pass' })
    expect(localeProxyDecision('/he/blog/rss.xml')).toEqual({ type: 'pass' })
    // EN feed lives outside [locale]: never rewritten to /en/…
    expect(localeProxyDecision('/blog/rss.xml')).toEqual({ type: 'pass' })
    expect(blogRssUrl('en')).toBe('https://erythro.ai/blog/rss.xml')
    expect(blogRssUrl('ru')).toBe('https://erythro.ai/ru/blog/rss.xml')
    expect(blogRssUrl('he')).toBe('https://erythro.ai/he/blog/rss.xml')
    expect(localeSwitchTarget('/blog/full-1', 'he')).toBe('/he/blog/full-1')
  })

  it('flag off: still 404, EN only', () => {
    setFlag(undefined)
    expect(localeProxyDecision('/ru/blog').type).toBe('not-found')
    expect(localeProxyDecision('/ru/blog/rss.xml').type).toBe('not-found')
    expect(liveLocalesForPath('/blog/full-1')).toEqual(['en'])
  })
})

describe('translations and pagination per language', () => {
  it('a post exists in a language only with its own title + body', () => {
    expect(blogPostLocales(FULL[0])).toEqual(['en', 'ru', 'he'])
    expect(blogPostLocales(HALF)).toEqual(['en', 'he'])
    expect(blogPostLocales(LEGACY)).toEqual(['en'])
  })

  it('index lists and page counts are per language', () => {
    expect(blogPostsForLocale(POSTS, 'en')).toHaveLength(8)
    expect(blogPostsForLocale(POSTS, 'he').map((p) => p.slug)).toContain('half')
    expect(blogPostsForLocale(POSTS, 'ru')).toHaveLength(6)
    expect(blogPageCountForLocale(POSTS, 'en')).toBe(2)
    expect(blogPageCountForLocale(POSTS, 'he')).toBe(2)
    expect(blogPageCountForLocale(POSTS, 'ru')).toBe(1)
  })

  it('live versions: page 2 has no RU, the HE-only post has no RU', () => {
    setFlag('ru,he')
    expect(blogIndexLiveLocales(POSTS, 1)).toEqual(['en', 'ru', 'he'])
    expect(blogIndexLiveLocales(POSTS, 2)).toEqual(['en', 'he'])
    expect(blogPostLiveLocales(HALF)).toEqual(['en', 'he'])
    setFlag(undefined)
    expect(blogIndexLiveLocales(POSTS, 1)).toEqual(['en'])
  })
})

describe('links inside posts', () => {
  it('site links follow the URL language, the free-audit LP follows the UI language', () => {
    setFlag('ru,he')
    expect(localizeBlogHref('/portfolio', 'ru', 'ru')).toBe('/ru/portfolio')
    expect(localizeBlogHref('https://erythro.ai/contacts', 'he', 'he')).toBe(
      'https://erythro.ai/he/contacts',
    )
    expect(localizeBlogHref('https://erythro.ai/portfolio/ember?x=1#a', 'ru', 'ru')).toBe(
      'https://erythro.ai/ru/portfolio/ember?x=1#a',
    )
    expect(localizeBlogHref('https://erythro.ai', 'ru', 'ru')).toBe('https://erythro.ai/ru')
    // Phase 6: the audit hub is live in RU too; the report status page has no versions
    expect(localizeBlogHref('https://erythro.ai/audit', 'ru', 'ru')).toBe('https://erythro.ai/ru/audit')
    expect(localizeBlogHref('https://erythro.ai/audit/report/1?k=x', 'ru', 'ru')).toBe(
      'https://erythro.ai/audit/report/1?k=x',
    )
    expect(localizeBlogHref('https://ai-audit-en.erythro.ai/', 'ru', 'ru')).toBe(
      'https://ai-audit-ru.erythro.ai/',
    )
    expect(localizeBlogHref('https://www.awwwards.com/x', 'ru', 'ru')).toBe(
      'https://www.awwwards.com/x',
    )
    expect(localizeBlogHref('https://erythro.ai.evil.com/x', 'ru', 'ru')).toBe(
      'https://erythro.ai.evil.com/x',
    )
    // EN URL: site links unchanged (UI language may still localize the LP, as before)
    expect(localizeBlogHref('https://erythro.ai/contacts', 'en', 'ru')).toBe(
      'https://erythro.ai/contacts',
    )
    expect(localizeBlogHref('https://ai-audit-en.erythro.ai/', 'en', 'he')).toBe(
      'https://ai-audit-he.erythro.ai/',
    )
  })

  it('mapLexicalLinks rewrites link URLs and keeps untouched docs by reference', () => {
    const link = (url: string) => ({
      type: 'link',
      fields: { linkType: 'custom', url },
      children: [{ type: 'text', text: 'x' }],
    })
    const doc = {
      root: {
        type: 'root',
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'a' }, link('/portfolio')] },
          { type: 'list', children: [{ type: 'listitem', children: [link('https://other.site/')] }] },
        ],
      },
    }
    const out = mapLexicalLinks(doc, (href) => (href === '/portfolio' ? '/ru/portfolio' : href))
    expect(out).not.toBe(doc)
    expect(JSON.stringify(out)).toContain('"url":"/ru/portfolio"')
    expect(JSON.stringify(out)).toContain('"url":"https://other.site/"')
    expect(out.root.children[1]).toBe(doc.root.children[1])
    expect(JSON.stringify(doc)).toContain('"url":"/portfolio"')
    expect(mapLexicalLinks(doc, (href) => href)).toBe(doc)
    expect(mapLexicalLinks(undefined, (href) => href)).toBeUndefined()
  })
})

describe('JSON-LD', () => {
  it('EN defaults: same URLs as before the phase, no translation links', () => {
    const article = buildBlogPostingSchema(FULL[0], 'en')
    expect(article['@id']).toBe('https://erythro.ai/blog/full-1#article')
    expect(article.isPartOf).toMatchObject({ '@id': 'https://erythro.ai/blog#blog', url: 'https://erythro.ai/blog' })
    expect(article).not.toHaveProperty('workTranslation')
    const crumbs = buildBlogBreadcrumbSchema(FULL[0], 'en')
    expect(crumbs.itemListElement.map((i) => [i.name, i.item])).toEqual([
      ['Home', 'https://erythro.ai'],
      ['Blog', 'https://erythro.ai/blog'],
      ['Title full-1 en', 'https://erythro.ai/blog/full-1'],
    ])
    const index = buildBlogIndexSchema(FULL, 'en')
    expect(index.inLanguage).toEqual(['en', 'ru', 'he'])
    expect(index.blogPost[0].url).toBe('https://erythro.ai/blog/full-1')
  })

  it('RU version: URLs in /ru, translationOfWork → EN; EN version lists workTranslation', () => {
    const live = ['en', 'ru', 'he'] as const
    const ru = buildBlogPostingSchema(FULL[0], 'ru', { urlLocale: 'ru', liveLocales: live })
    expect(ru['@id']).toBe('https://erythro.ai/ru/blog/full-1#article')
    expect(ru.inLanguage).toBe('ru')
    expect(ru.isPartOf).toMatchObject({ url: 'https://erythro.ai/ru/blog' })
    expect(ru).toMatchObject({ translationOfWork: { '@id': 'https://erythro.ai/blog/full-1#article' } })
    const en = buildBlogPostingSchema(FULL[0], 'en', { urlLocale: 'en', liveLocales: live })
    expect(en).toMatchObject({
      workTranslation: [
        { '@id': 'https://erythro.ai/ru/blog/full-1#article' },
        { '@id': 'https://erythro.ai/he/blog/full-1#article' },
      ],
    })
    const crumbs = buildBlogBreadcrumbSchema(FULL[0], 'ru', { urlLocale: 'ru' })
    expect(crumbs.itemListElement.map((i) => [i.name, i.item])).toEqual([
      ['Главная', 'https://erythro.ai/ru'],
      ['Блог', 'https://erythro.ai/ru/blog'],
      ['Title full-1 ru', 'https://erythro.ai/ru/blog/full-1'],
    ])
    const index = buildBlogIndexSchema(FULL, 'he', { urlLocale: 'he' })
    expect(index.inLanguage).toBe('he')
    expect(index.url).toBe('https://erythro.ai/he/blog')
    expect(index.blogPost[0].url).toBe('https://erythro.ai/he/blog/full-1')
  })
})

describe('index metadata', () => {
  it('flag off: EN as before (relative canonical, RSS link, no hreflang)', () => {
    setFlag(undefined)
    const meta = blogIndexMetadata('en', 1, POSTS)
    expect(meta.title).toBe('Blog: GEO, AI Visibility & Web Development | Erythro.ai')
    expect(meta.alternates).toEqual({
      canonical: '/blog',
      types: { 'application/rss+xml': 'https://erythro.ai/blog/rss.xml' },
    })
    expect(meta.robots).toEqual({ index: true, follow: true })
  })

  it('flag on: RU page 1 in Russian with full hreflang; page 2 hreflang without RU', () => {
    setFlag('ru,he')
    const ru = blogIndexMetadata('ru', 1, POSTS)
    expect(ru.title).toBe('Блог: GEO, видимость в AI и создание сайтов | Erythro.ai')
    expect(ru.alternates).toMatchObject({ canonical: 'https://erythro.ai/ru/blog' })
    expect(ru.alternates).toMatchObject({
      types: { 'application/rss+xml': 'https://erythro.ai/ru/blog/rss.xml' },
    })
    const he2 = blogIndexMetadata('he', 2, POSTS)
    expect(he2.alternates).toEqual({
      canonical: 'https://erythro.ai/he/blog/page/2',
      languages: {
        en: 'https://erythro.ai/blog/page/2',
        he: 'https://erythro.ai/he/blog/page/2',
        'x-default': 'https://erythro.ai/blog/page/2',
      },
    })
  })
})

describe('sitemap', () => {
  it('posts and index pages list only their existing language versions', () => {
    setFlag('ru,he')
    const out = withLocaleVersions([
      { path: '/blog/half', priority: 0.75, locales: blogPostLocales(HALF) },
      { path: '/blog/page/2', priority: 0.7, locales: ['en', 'he'] },
    ])
    expect(out.map((row) => row.url)).toEqual([
      'https://erythro.ai/blog/half',
      'https://erythro.ai/he/blog/half',
      'https://erythro.ai/blog/page/2',
      'https://erythro.ai/he/blog/page/2',
    ])
  })
})

describe('markdown negotiation', () => {
  it('flag on: RU index lists only RU posts and has one page', async () => {
    setFlag('ru,he')
    const ru = await generateMarkdownForRoute('/ru/blog', 'en')
    expect(ru.status).toBe(200)
    expect(ru.markdown).toContain('# Блог — Erythro.ai')
    expect(ru.markdown).toContain('- **Canonical URL:** https://erythro.ai/ru/blog')
    expect(ru.markdown).toContain('(https://erythro.ai/ru/blog/full-1)')
    expect(ru.markdown).not.toContain('half')
    expect(ru.markdown).not.toContain('legacy')
    expect((await generateMarkdownForRoute('/ru/blog/page/2', 'ru')).status).toBe(404)
    const he2 = await generateMarkdownForRoute('/he/blog/page/2', 'he')
    expect(he2.status).toBe(200)
    expect(he2.markdown).toContain('- **Canonical URL:** https://erythro.ai/he/blog/page/2')
  }, 30_000)

  it('flag on: posts 404 in a missing language; links follow the URL language', async () => {
    setFlag('ru,he')
    expect((await generateMarkdownForRoute('/ru/blog/half', 'ru')).status).toBe(404)
    expect((await generateMarkdownForRoute('/ru/blog/legacy', 'ru')).status).toBe(404)
    const he = await generateMarkdownForRoute('/he/blog/half', 'he')
    expect(he.status).toBe(200)
    expect(he.markdown).toContain('- **Canonical URL:** https://erythro.ai/he/blog/half')
    expect(he.markdown).toContain(
      '- **Language versions:** [English](https://erythro.ai/blog/half) · [עברית](https://erythro.ai/he/blog/half)',
    )
    expect(he.markdown).toContain('(https://erythro.ai/he/portfolio)')
    expect(he.markdown).toContain('(https://ai-audit-he.erythro.ai/)')
    expect(he.markdown).toContain('[Blog index](https://erythro.ai/he/blog)')
  }, 30_000)

  it('flag off: /ru/blog 404, EN index + post unchanged', async () => {
    setFlag(undefined)
    expect((await generateMarkdownForRoute('/ru/blog', 'ru')).status).toBe(404)
    const index = await generateMarkdownForRoute('/blog', 'en')
    expect(index.markdown).toContain('- **Canonical URL:** https://erythro.ai/blog\n')
    expect(index.markdown).toContain('(https://erythro.ai/blog/full-1)')
    expect(index.markdown).toContain('(https://erythro.ai/blog/page/2)')
    expect((await generateMarkdownForRoute('/blog/page/2', 'en')).markdown).toContain(
      '(https://erythro.ai/blog/legacy)',
    )
    expect(index.markdown).not.toContain('Language versions')
    const en = await generateMarkdownForRoute('/blog/full-1', 'en')
    expect(en.markdown).toContain(
      '- **Canonical URL:** https://erythro.ai/blog/full-1\n- **Publisher:** Erythro.ai',
    )
  }, 30_000)
})

describe('llms.txt', () => {
  it('lists Blog next to each language home', () => {
    setFlag('ru,he')
    const body = buildLlmsTxt()
    expect(body).toContain('[Блог](https://erythro.ai/ru/blog)')
    expect(body).toContain('[בלוג](https://erythro.ai/he/blog)')
  })
})
