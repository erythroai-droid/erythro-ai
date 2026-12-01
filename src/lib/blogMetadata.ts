/**
 * Metadata of the blog index pages (`/blog`, `/blog/page/{n}` × en/ru/he) — locale routes Phase 5.
 * Kept apart from `blogIndexRoute.tsx` (which renders client components) so tests can import it.
 */
import type { Metadata } from 'next'
import type { BlogPost } from '@/lib/blogPosts'
import { blogIndexHref, blogUi, tBlog } from '@/lib/blogPosts'
import { blogIndexLiveLocales } from '@/lib/blogLocale'
import type { SiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

/** Metadata of index page `page` in `locale`; `posts` = every published post. */
export function blogIndexMetadata(
  locale: SiteLocale,
  page: number,
  posts: readonly Pick<BlogPost, 'title' | 'body'>[],
): Metadata {
  const title =
    page <= 1
      ? tBlog(blogUi.metaTitle, locale)
      : `${tBlog(blogUi.indexTitle, locale)} — ${tBlog(blogUi.pageMetaSuffix, locale)} ${page} | Erythro.ai`
  const description = tBlog(blogUi.metaDescription, locale)
  const meta = localePageMetadata({
    path: blogIndexHref(page),
    locale,
    title,
    description,
    liveLocales: blogIndexLiveLocales(posts, page),
  })
  return {
    ...meta,
    // The RSS feed is EN-only (`/blog/rss.xml`, outside `[locale]`): advertise it on the EN index.
    ...(page <= 1 && locale === 'en'
      ? {
          alternates: {
            ...meta.alternates,
            types: { 'application/rss+xml': `${SITE_URL}/blog/rss.xml` },
          },
        }
      : {}),
    robots: { index: true, follow: true },
  }
}
