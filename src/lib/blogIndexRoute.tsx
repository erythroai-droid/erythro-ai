/**
 * Shared blog index route (`/blog`, `/blog/page/{n}` × en/ru/he) — locale routes Phase 5.
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 5».
 *
 * EN: every post, SSR `en` + client prefs (as before). RU/HE: only posts translated into the URL
 * language (§3.7), so their page count may be smaller; SSR in the URL language.
 */
import React from 'react'
import BlogClient from '@/app/(frontend)/[locale]/blog/BlogClient'
import { BlogIndexJsonLd } from '@/components/blog/BlogPostJsonLd'
import { getCachedShellSiteContent } from '@/lib/getSiteContent'
import type { BlogPost } from '@/lib/blogPosts'
import { sliceBlogPage } from '@/lib/blogPosts'
import { blogIndexLiveLocales, blogPostsForLocale } from '@/lib/blogLocale'
import type { SiteLocale } from '@/lib/localePath'

export { blogIndexMetadata } from '@/lib/blogMetadata'

/** Index page body: JSON-LD + client shell. `page` must already be validated for `locale`. */
export async function BlogIndexView({
  locale,
  page,
  posts,
}: {
  locale: SiteLocale
  page: number
  posts: readonly BlogPost[]
}) {
  const content = await getCachedShellSiteContent()
  const listed = blogPostsForLocale(posts, locale)
  const { items, page: safePage, totalPages } = sliceBlogPage(listed, page)

  return (
    <>
      <BlogIndexJsonLd
        posts={items}
        locale={locale}
        urlLocale={locale}
        liveLocales={blogIndexLiveLocales(posts, safePage)}
      />
      {locale === 'en' ? (
        <BlogClient
          initialLocale="en"
          content={content}
          posts={items}
          page={safePage}
          totalPages={totalPages}
          clientHydratePrefs
        />
      ) : (
        <BlogClient
          initialLocale={locale}
          content={content}
          posts={items}
          page={safePage}
          totalPages={totalPages}
          pathLocale={locale}
        />
      )}
    </>
  )
}
