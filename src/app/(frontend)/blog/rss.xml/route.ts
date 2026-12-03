import { blogRssResponse } from '@/lib/blogRss'

export const revalidate = 3600

/**
 * EN blog RSS 2.0 (classic SEO aggregators, some AI ingest pipelines). Lives outside `[locale]`:
 * paths with a dot skip the proxy, so `/blog/rss.xml` is never rewritten to `/en/…`.
 * RU/HE feeds: `[locale]/blog/rss.xml`.
 */
export async function GET() {
  return blogRssResponse('en')
}
