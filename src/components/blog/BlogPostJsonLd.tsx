import {
  buildBlogBreadcrumbSchema,
  buildBlogIndexSchema,
  buildBlogPostingSchema,
  type BlogSchemaUrlOptions,
} from '@/lib/blogSchema'
import type { BlogPost } from '@/lib/blogPosts'
import type { SiteLocale } from '@/lib/localePath'

export function BlogIndexJsonLd({
  posts,
  locale,
  urlLocale,
  liveLocales,
  postLocale,
}: {
  posts: BlogPost[]
  locale: string
  /** Optional link language per listed post (EN when its version in `urlLocale` is not live). */
  postLocale?: (post: BlogPost) => SiteLocale
} & BlogSchemaUrlOptions) {
  const schema = buildBlogIndexSchema(posts, locale, { urlLocale, liveLocales, postLocale })
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  )
}

export function BlogPostJsonLd({
  post,
  locale,
  urlLocale,
  liveLocales,
}: { post: BlogPost; locale: string } & BlogSchemaUrlOptions) {
  const article = buildBlogPostingSchema(post, locale, { urlLocale, liveLocales })
  const crumbs = buildBlogBreadcrumbSchema(post, locale, { urlLocale })
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(article) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }}
      />
    </>
  )
}
