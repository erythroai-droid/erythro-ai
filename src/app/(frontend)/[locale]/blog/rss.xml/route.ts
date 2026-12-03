import { blogRssResponse } from '@/lib/blogRss'
import { BLOG_SECTION, blogRssUrl } from '@/lib/blogLocale'
import { isSiteLocale } from '@/lib/localePath'
import { hasLocaleRoute, routableLocales } from '@/lib/localeRoutes'

export const revalidate = 3600

/** RU/HE feeds that the LOCALE_ROUTES flag switches on (EN has its own route, `/blog/rss.xml`). */
export function generateStaticParams() {
  return routableLocales()
    .filter((locale) => locale !== 'en')
    .map((locale) => ({ locale }))
}

/**
 * `/ru/blog/rss.xml`, `/he/blog/rss.xml` — posts translated into the URL language.
 * Paths with a dot skip the proxy matcher, so this route checks the flag and section itself:
 * `/en/blog/rss.xml` → 308 to the EN feed, a language that is not live → 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale === 'en') {
    return Response.redirect(blogRssUrl('en'), 308)
  }
  if (!isSiteLocale(locale) || !hasLocaleRoute(locale, BLOG_SECTION)) {
    return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  return blogRssResponse(locale)
}
