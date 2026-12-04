import { requireRouteLocale } from '@/lib/routeLocale'
import React from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import BlogPostClient from './BlogPostClient'
import { BlogPostJsonLd } from '@/components/blog/BlogPostJsonLd'
import FaqJsonLd from '@/components/FaqJsonLd'
import { faqItemsFromBlogBody } from '@/lib/blogBodyFaq'
import { getCachedSiteContent } from '@/lib/getSiteContent'
import {
  getAllPublishedBlogSlugs,
  getBlogPostBySlug,
  getCachedPublishedBlogPosts,
} from '@/lib/blogCms'
import { blogUi, tBlog, type BlogPost } from '@/lib/blogPosts'
import { BLOG_SECTION, blogPostLiveLocales, blogPostLocales } from '@/lib/blogLocale'
import { ownText } from '@/lib/localeContent'
import { absoluteLocaleUrl, isSiteLocale, type SiteLocale } from '@/lib/localePath'
import { localePageMetadata } from '@/lib/localePageMetadata'
import { defaultShareImages } from '@/lib/ogImages'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

/**
 * Full Route Cache / CDN: static HTML with ISR (PIT-056).
 * EN (`/blog/{slug}`): SSR `en`, locale hydrates client-side (as before).
 * RU/HE (`/ru/blog/{slug}`, behind LOCALE_ROUTES): SSR in the URL language; only when the post has
 * its own title + body in that language (plan §3.7), otherwise 404.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

interface BlogPostPageProps {
  params: Promise<{ locale: string; slug: string }>
}

export async function generateStaticParams({ params }: { params: { locale?: string } }) {
  const locale = params?.locale && isSiteLocale(params.locale) ? params.locale : 'en'
  try {
    if (locale === 'en') {
      const slugs = await getAllPublishedBlogSlugs()
      return slugs.filter((slug) => slug !== 'page').map((slug) => ({ slug }))
    }
    const posts = await getCachedPublishedBlogPosts()
    return posts
      .filter((post) => post.slug !== 'page' && blogPostLocales(post).includes(locale))
      .map((post) => ({ slug: post.slug }))
  } catch {
    return []
  }
}

/** SEO strings in the URL language. EN keeps the historical fallbacks; RU/HE never show EN text. */
function postSeo(post: BlogPost, locale: SiteLocale) {
  const pick = (field: BlogPost['title'] | undefined) =>
    locale === 'en' ? tBlog(field, locale) : ownText(field, locale)
  const title = pick(post.title)
  const seoTitle = pick(post.seoTitle)
  const blogWord = locale === 'en' ? 'Blog' : tBlog(blogUi.indexTitle, locale)
  return {
    title,
    metaTitle: seoTitle || `${title} | ${blogWord} | Erythro.ai`,
    ogTitle: seoTitle || `${title} | Erythro.ai`,
    description: pick(post.seoDescription) || pick(post.excerpt),
  }
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { locale, slug } = await params
  const post = await getBlogPostBySlug(slug)
  if (!post || !isSiteLocale(locale) || !blogPostLocales(post).includes(locale)) {
    return { title: 'Post not found | Erythro.ai', robots: { index: false, follow: false } }
  }

  const { title, metaTitle, ogTitle, description } = postSeo(post, locale)
  const ogImage = post.cover?.src || defaultShareImages(metaTitle).twitterImages[0]
  const meta = localePageMetadata({
    path: `${BLOG_SECTION}/${post.slug}`,
    locale,
    title: metaTitle,
    description,
    ogTitle,
    ogType: 'article',
    ogImage,
    ogImageAlt: title,
    liveLocales: blogPostLiveLocales(post),
  })

  return {
    ...meta,
    openGraph: {
      ...meta.openGraph,
      type: 'article',
      publishedTime: post.publishedAt || undefined,
      modifiedTime: post.updatedAt || undefined,
      tags: post.tags,
    },
    // Blog posts have always used the <title> (not the OG title) on Twitter.
    twitter: { ...meta.twitter, title: metaTitle },
    robots: { index: true, follow: true },
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const locale = await requireRouteLocale(params, BLOG_SECTION)
  const { slug } = await params
  // Reserved for /blog/page/[n] pagination route.
  if (slug === 'page') notFound()
  const post = await getBlogPostBySlug(slug)
  if (!post) notFound()
  // Plan §3.7: no EN fallback under /ru, /he.
  if (!blogPostLocales(post).includes(locale)) notFound()

  // Warm cache / ensure list is consistent with detail
  await getCachedPublishedBlogPosts()
  const content = await getCachedSiteContent()
  const liveLocales = blogPostLiveLocales(post)
  const pageUrl = absoluteLocaleUrl(locale, `${BLOG_SECTION}/${post.slug}`, SITE_URL)
  // CMS `faq` field first; otherwise the «FAQ» section written in the body (same language as the page).
  const faqItems = post.faq?.items?.length
    ? post.faq.items
    : faqItemsFromBlogBody(post.body?.[locale] ?? post.body?.en, locale)

  return (
    <>
      <BlogPostJsonLd post={post} locale={locale} urlLocale={locale} liveLocales={liveLocales} />
      {faqItems.length ? <FaqJsonLd items={faqItems} locale={locale} id={`${pageUrl}#faq`} /> : null}
      {locale === 'en' ? (
        <BlogPostClient initialLocale="en" content={content} post={post} clientHydratePrefs />
      ) : (
        <BlogPostClient
          initialLocale={locale}
          content={content}
          post={post}
          pathLocale={locale}
        />
      )}
    </>
  )
}
