import { requireRouteLocale } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { getCachedPublishedBlogPosts } from '@/lib/blogCms'
import { BLOG_SECTION, blogPageCountForLocale } from '@/lib/blogLocale'
import { BlogIndexView, blogIndexMetadata } from '@/lib/blogIndexRoute'
import { isSiteLocale, localePath } from '@/lib/localePath'

export const dynamic = 'force-static'
export const revalidate = 3600

type Props = { params: Promise<{ locale: string; page: string }> }

/**
 * Pages 2…N of each language: `params.locale` comes from the `[locale]` layout's static params.
 * RU/HE count only their translated posts, so they may have fewer pages than EN.
 */
export async function generateStaticParams({ params }: { params: { locale?: string } }) {
  const locale = params?.locale && isSiteLocale(params.locale) ? params.locale : 'en'
  const posts = await getCachedPublishedBlogPosts()
  const totalPages = blogPageCountForLocale(posts, locale)
  // Page 1 lives at /blog; only emit 2…N
  return Array.from({ length: Math.max(0, totalPages - 1) }, (_, i) => ({
    page: String(i + 2),
  }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, page: raw } = await params
  const pageNum = Number(raw)
  if (!isSiteLocale(locale) || !Number.isInteger(pageNum) || pageNum < 2) {
    return { robots: { index: false, follow: true } }
  }

  const posts = await getCachedPublishedBlogPosts()
  if (pageNum > blogPageCountForLocale(posts, locale)) {
    return { robots: { index: false, follow: true } }
  }
  return blogIndexMetadata(locale, pageNum, posts)
}

export default async function BlogPagedPage({ params }: Props) {
  const locale = await requireRouteLocale(params, BLOG_SECTION)
  const { page: raw } = await params
  const pageNum = Number(raw)
  if (!Number.isInteger(pageNum) || pageNum < 1) notFound()
  if (pageNum === 1) permanentRedirect(localePath(locale, BLOG_SECTION))

  const posts = await getCachedPublishedBlogPosts()
  if (pageNum > blogPageCountForLocale(posts, locale)) notFound()

  return <BlogIndexView locale={locale} page={pageNum} posts={posts} />
}
