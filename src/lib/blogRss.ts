/**
 * Blog RSS 2.0 per language: EN `/blog/rss.xml` (route outside `[locale]`, unchanged URL) and
 * `/ru|he/blog/rss.xml` (`[locale]/blog/rss.xml`, live with the RU/HE blog). A language feed lists
 * only the posts translated into it — the same set as that language's blog index (`blogLocale.ts`).
 */
import { blogBodyPlain, getCachedPublishedBlogPosts } from '@/lib/blogCms'
import { blogPostsForLocale, blogRssUrl } from '@/lib/blogLocale'
import { blogUi, tBlog, type BlogPost } from '@/lib/blogPosts'
import { absoluteLocaleUrl, type SiteLocale } from '@/lib/localePath'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai').replace(/\/+$/, '')

const CHANNEL_TITLE: Record<SiteLocale, string> = {
  en: 'Erythro.ai Blog',
  ru: 'Блог Erythro.ai',
  he: 'הבלוג של Erythro.ai',
}

/** EN keeps the original feed text; RU/HE reuse the blog index description. */
function channelDescription(locale: SiteLocale): string {
  if (locale === 'en') return 'GEO, AI visibility, CRO, and engineering articles from Erythro.ai.'
  return tBlog(blogUi.metaDescription, locale)
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildBlogRss(posts: readonly BlogPost[], locale: SiteLocale): string {
  const items = blogPostsForLocale(posts, locale)
    .map((post) => {
      const title = tBlog(post.title, locale)
      const description = tBlog(post.excerpt, locale) || blogBodyPlain(post, locale).slice(0, 500)
      const link = absoluteLocaleUrl(locale, `/blog/${post.slug}`, SITE_URL)
      const pubDate = post.publishedAt
        ? new Date(post.publishedAt).toUTCString()
        : new Date(post.updatedAt || Date.now()).toUTCString()
      return `    <item>
      <title>${xmlEscape(title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${xmlEscape(description)}</description>
    </item>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEscape(CHANNEL_TITLE[locale])}</title>
    <link>${absoluteLocaleUrl(locale, '/blog', SITE_URL)}</link>
    <description>${xmlEscape(channelDescription(locale))}</description>
    <language>${locale}</language>
    <atom:link href="${blogRssUrl(locale)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`
}

export async function blogRssResponse(locale: SiteLocale): Promise<Response> {
  const posts = await getCachedPublishedBlogPosts()
  return new Response(buildBlogRss(posts, locale), {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
