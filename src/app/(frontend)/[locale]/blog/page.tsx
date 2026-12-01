import { requireRouteLocale, type LocaleRouteParams } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { getCachedPublishedBlogPosts } from '@/lib/blogCms'
import { BLOG_SECTION } from '@/lib/blogLocale'
import { BlogIndexView, blogIndexMetadata } from '@/lib/blogIndexRoute'
import { isSiteLocale } from '@/lib/localePath'

/**
 * Full Route Cache / CDN: static HTML with ISR. Must not call cookies()/headers()
 * anywhere in this tree (PIT-056).
 * EN (`/blog`): SSR `en`, locale hydrates client-side (as before).
 * RU/HE (`/ru/blog`, `/he/blog`, behind LOCALE_ROUTES): SSR in the URL language, only posts
 * translated into it (plan §3.7).
 */
export const dynamic = 'force-static'
export const revalidate = 3600

type Props = { params: LocaleRouteParams }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isSiteLocale(locale)) return {}
  return blogIndexMetadata(locale, 1, await getCachedPublishedBlogPosts())
}

export default async function BlogPage({ params }: Props) {
  const locale = await requireRouteLocale(params, BLOG_SECTION)
  const posts = await getCachedPublishedBlogPosts()
  return <BlogIndexView locale={locale} page={1} posts={posts} />
}
