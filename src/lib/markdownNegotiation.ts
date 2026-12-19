import { getCachedSiteContent } from './getSiteContent'
import { aboutPage, tAbout } from './aboutPage'
import { contactsPage, tContacts } from './contactsPage'
import { getCachedLegalPage } from './legalPages.server'
import { tLegal, type LegalPageId } from './legalPages'
import {
  getCachedPortfolioProjects,
  getCachedPortfolioCategories,
  getPortfolioProjectBySlug,
  getCachedServicePages,
  getServicePageBySlug,
  getOrderPlanBySlug,
} from './cmsPages'
import { getCachedPublishedBlogPosts, getBlogPostBySlug, blogBodyPlain } from './blogCms'
import { blogRssUrl } from './blogLocale'
import {
  blogIndexHref,
  blogUi,
  formatBlogDate,
  sliceBlogPage,
  tBlog,
} from './blogPosts'
import { tLocale, tLocaleList } from './servicePages'
import { formatPageFaqBlock, formatPageFaqMarkdown } from './pageFaq'
import { isPriceOnRequest, priceOnRequestLabel } from './priceOnRequest'
import { DEFAULT_LOCALE, absoluteLocaleUrl, parsePathLocale } from './localePath'
import { liveLocalesForPath, liveUrlLocale } from './localeRoutes'
import { liveItemLocales, portfolioProjectLocales, serviceLocales } from './localeContent'
import {
  blogIndexLiveLocales,
  blogPageCountForLocale,
  blogPostLiveLocales,
  blogPostLocales,
  blogPostsForLocale,
  localizeBlogHref,
} from './blogLocale'

export { shouldServeMarkdown } from './markdownAccept'

const SUPPORTED_LOCALES = ['en', 'ru', 'he'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

export function resolveLocale(loc?: string | null): SupportedLocale {
  if (loc && SUPPORTED_LOCALES.includes(loc.toLowerCase() as SupportedLocale)) {
    return loc.toLowerCase() as SupportedLocale
  }
  return 'en'
}

/**
 * Estimates token count for Markdown content (~4 characters per token).
 */
export function estimateMarkdownTokens(markdown: string): number {
  if (!markdown) return 0
  return Math.max(1, Math.ceil(markdown.length / 4))
}

const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  en: 'English',
  ru: 'Русский',
  he: 'עברית',
}

/**
 * Generates clean, structured Markdown representation for any site route.
 *
 * Locale URL routing (docs/architecture/locale-url-routing.md §3.9): a live prefixed path
 * (`/ru`, `/he`) fixes the language and wins over `rawLocale` (cookie / Accept-Language);
 * a prefixed path that is not live yet 404s, like its HTML. `/en/…` is treated as EN.
 */
export async function generateMarkdownForRoute(
  rawPath: string,
  rawLocale?: string | null,
): Promise<{ markdown: string; status: number }> {
  const requested = (rawPath.split('?')[0] || '/').replace(/\/+$/, '') || '/'
  const { prefix, path: barePath } = parsePathLocale(requested)
  const liveLocale = liveUrlLocale(requested)
  if (liveLocale === null) {
    return {
      status: 404,
      markdown: generateNotFoundMarkdown(requested, resolveLocale(prefix)),
    }
  }
  const prefixedUrl = prefix != null && prefix !== DEFAULT_LOCALE
  const locale = prefixedUrl ? resolveLocale(liveLocale) : resolveLocale(rawLocale)
  const pathname = prefix ? barePath : requested
  /** Language of the URL being described (canonical / language versions). */
  const urlLocale: SupportedLocale = prefixedUrl ? locale : DEFAULT_LOCALE

  // 1. Home page
  if (pathname === '/' || pathname === '/home') {
    return {
      status: 200,
      markdown: await generateHomeMarkdown(locale, urlLocale),
    }
  }

  // 2. About page
  if (pathname === '/about') {
    return {
      status: 200,
      markdown: await generateAboutMarkdown(locale, urlLocale),
    }
  }

  // 3. Contacts page
  if (pathname === '/contacts') {
    return {
      status: 200,
      markdown: await generateContactsMarkdown(locale, urlLocale),
    }
  }

  // 4. Portfolio index
  if (pathname === '/portfolio') {
    return {
      status: 200,
      markdown: await generatePortfolioIndexMarkdown(locale, urlLocale),
    }
  }

  // 5. Portfolio project detail
  if (pathname.startsWith('/portfolio/')) {
    const slug = pathname.slice('/portfolio/'.length).trim()
    const md = await generatePortfolioProjectMarkdown(slug, locale, urlLocale)
    if (md) return { status: 200, markdown: md }
    return { status: 404, markdown: generateNotFoundMarkdown(pathname, locale) }
  }

  // 6. Services index — markdown-only (no HTML page); EN URL only, so `/ru/services` 404s like
  // its HTML instead of a RU page canonical to the EN URL.
  if (pathname === '/services') {
    if (prefixedUrl) {
      return { status: 404, markdown: generateNotFoundMarkdown(requested, locale) }
    }
    return {
      status: 200,
      markdown: await generateServicesIndexMarkdown(locale),
    }
  }

  // 7. Services detail
  if (pathname.startsWith('/services/')) {
    const slug = pathname.slice('/services/'.length).trim()
    const md = await generateServiceDetailMarkdown(slug, locale, urlLocale)
    if (md) return { status: 200, markdown: md }
    return { status: 404, markdown: generateNotFoundMarkdown(pathname, locale) }
  }

  // 8. Blog index (+ paginated /blog/page/N). RU/HE URLs list only their translated posts.
  if (pathname === '/blog') {
    return {
      status: 200,
      markdown: await generateBlogIndexMarkdown(locale, 1, urlLocale),
    }
  }
  const blogPageMatch = pathname.match(/^\/blog\/page\/(\d+)$/)
  if (blogPageMatch) {
    const pageNum = Number(blogPageMatch[1])
    const all = await getCachedPublishedBlogPosts()
    const totalPages = blogPageCountForLocale(all, urlLocale)
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > totalPages) {
      return { status: 404, markdown: generateNotFoundMarkdown(pathname, locale) }
    }
    return {
      status: 200,
      markdown: await generateBlogIndexMarkdown(locale, pageNum, urlLocale),
    }
  }

  // 8b. Blog post detail
  if (pathname.startsWith('/blog/')) {
    const slug = pathname.slice('/blog/'.length).trim()
    if (slug && slug !== 'rss.xml' && !slug.startsWith('page/')) {
      const md = await generateBlogPostMarkdown(slug, locale, urlLocale)
      if (md) return { status: 200, markdown: md }
      return { status: 404, markdown: generateNotFoundMarkdown(pathname, locale) }
    }
  }

  // 9. Legal pages
  if (pathname === '/privacy' || pathname === '/terms' || pathname === '/accessibility') {
    const pageId = pathname.slice(1) as LegalPageId
    const md = await generateLegalMarkdown(pageId, locale, urlLocale)
    if (md) return { status: 200, markdown: md }
    return { status: 404, markdown: generateNotFoundMarkdown(pathname, locale) }
  }

  if (pathname === '/audit') {
    return {
      status: 200,
      markdown: generateAuditMarkdownStub(locale, urlLocale),
    }
  }

  // 10. Order / Solution Plan detail
  if (pathname.startsWith('/order/')) {
    const slug = pathname.slice('/order/'.length).trim()
    const md = await generateOrderPlanMarkdown(slug, locale, urlLocale)
    if (md) return { status: 200, markdown: md }
    return { status: 404, markdown: generateNotFoundMarkdown(pathname, locale) }
  }

  // Fallback 404
  return {
    status: 404,
    markdown: generateNotFoundMarkdown(pathname, locale),
  }
}

/* ========================================================================= */
/* Generators                                                                */
/* ========================================================================= */

/**
 * Canonical URL of `path` in the URL language. EN keeps the historical form (`https://erythro.ai/`
 * for the home page, `https://erythro.ai/about` otherwise).
 */
function markdownCanonical(path: string, urlLocale: SupportedLocale): string {
  if (urlLocale === DEFAULT_LOCALE) return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`
  return absoluteLocaleUrl(urlLocale, path, SITE_URL)
}

/**
 * `- **Language versions:** …` while `path` is live in several languages, else `null`.
 * `live` — per-item pages pass their translated live set (`liveItemLocales`, plan §3.7).
 */
function markdownLanguageVersions(
  path: string,
  live: readonly SupportedLocale[] = liveLocalesForPath(path),
): string | null {
  if (live.length < 2) return null
  const versions = live.map(
    (code) => `[${LANGUAGE_NAMES[code]}](${markdownCanonical(path, code)})`,
  )
  return `- **Language versions:** ${versions.join(' · ')}`
}

/**
 * @param urlLocale language of the URL being described (`/ru` → `ru`). EN URL + `?locale=ru`
 *   stays `en` here: the canonical is still `/`.
 */
async function generateHomeMarkdown(
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string> {
  const content = await getCachedSiteContent()
  const canonicalUrl = markdownCanonical('/', urlLocale)
  const languageVersions = markdownLanguageVersions('/')

  const lines: string[] = []

  // Header & Title
  const mainHeading = content.hero.mainHeading[locale] || content.hero.mainHeading.en
  const preHeading = content.hero.preHeading[locale] || content.hero.preHeading.en
  const subtext = content.hero.subtext[locale] || content.hero.subtext.en

  lines.push(`# Erythro.ai — ${mainHeading}`)
  lines.push('')
  lines.push(`> **${preHeading}** — ${subtext}`)
  lines.push('')
  lines.push(`- **Canonical URL:** ${canonicalUrl}`)
  if (languageVersions) lines.push(languageVersions)
  lines.push(`- **Official Site:** ${SITE_URL}`)
  lines.push(`- **Location:** Eilat, Israel`)
  lines.push(`- **Email:** ${content.siteSettings.email || 'order@erythro.ai'}`)
  lines.push(`- **Phone:** ${content.siteSettings.phone || '+972 50 530 83 05'}`)
  lines.push(`- **LLMs Guide:** ${SITE_URL}/llms.txt`)
  lines.push('')

  // Services section
  lines.push(`## ${content.services.sectionTitle[locale] || 'Services'}`)
  if (content.services.sectionSubtitle[locale]) {
    lines.push(`*${content.services.sectionSubtitle[locale]}*`)
    lines.push('')
  }
  for (const item of content.services.items) {
    const title = item.title[locale] || item.title.en
    const features = item.features[locale] || item.features.en || []
    const link = item.slug ? ` [Learn more](${SITE_URL}/services/${item.slug})` : ''
    lines.push(`### ${item.number}. ${title}${link}`)
    if (features.length) {
      for (const feat of features) {
        lines.push(`- ${feat}`)
      }
    }
    lines.push('')
  }

  // Solution Packages
  lines.push(`## ${content.solutions.sectionTitle[locale] || 'Solutions & Plans'}`)
  if (content.solutions.sectionSubtitle[locale]) {
    lines.push(`*${content.solutions.sectionSubtitle[locale]}*`)
    lines.push('')
  }
  for (const card of content.solutions.cards) {
    const cardTitle = card.title[locale] || card.title.en
    const pricePrefix = card.pricePrefix ? card.pricePrefix[locale] || card.pricePrefix.en : ''
    const price = isPriceOnRequest(card.price)
      ? priceOnRequestLabel(locale)
      : `${pricePrefix ? pricePrefix + ' ' : ''}${card.currency === 'ILS' ? '₪' : card.currency === 'EUR' ? '€' : '$'}${card.price}`
    lines.push(`### ${cardTitle} (${price})`)
    for (const f of card.features) {
      const label = f.label?.[locale] || f.label?.en || ''
      const val = f.value?.[locale] || f.value?.en || ''
      if (label && val) {
        lines.push(`- **${label}:** ${val}`)
      } else if (label || val) {
        lines.push(`- ${label || val}`)
      }
    }
    lines.push(`- [View plan details](${SITE_URL}/order/${card.id})`)
    lines.push('')
  }

  // Case Studies / Featured Project
  lines.push(`## ${content.caseStudies.cardTitle[locale] || 'Featured Case Study'}`)
  lines.push(`*${content.caseStudies.cardDescription[locale] || ''}*`)
  lines.push(`- Category: ${content.caseStudies.cardCategory[locale] || ''}`)
  lines.push(`- [Explore all portfolio case studies](${SITE_URL}/portfolio)`)
  lines.push('')

  // FAQ
  lines.push(`## ${content.faq.sectionTitle[locale] || 'Frequently Asked Questions'}`)
  lines.push('')
  for (const item of content.faq.items) {
    const q = item.question[locale] || item.question.en
    const a = item.answer[locale] || item.answer.en
    lines.push(`### Q: ${q}`)
    lines.push(`${a}`)
    lines.push('')
  }

  // Contact Footer
  lines.push(`## Contact & Office`)
  lines.push(`- **Email:** ${content.siteSettings.email || 'order@erythro.ai'}`)
  lines.push(`- **Phone:** ${content.siteSettings.phone || '+972 50 530 83 05'}`)
  lines.push(`- **Location:** Eilat, Israel`)
  if (content.siteSettings.telegram) lines.push(`- **Telegram:** ${content.siteSettings.telegram}`)
  if (content.siteSettings.facebook) lines.push(`- **Facebook:** ${content.siteSettings.facebook}`)
  lines.push('')

  return lines.join('\n').trim() + '\n'
}

async function generateAboutMarkdown(
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string> {
  const content = await getCachedSiteContent()
  const title = tAbout(aboutPage.title, locale)
  const intro = tAbout(aboutPage.intro, locale)
  const metaDesc = tAbout(aboutPage.metaDescription, locale)
  const factsHeading = tAbout(aboutPage.factsHeading, locale)
  const servicesHeading = tAbout(aboutPage.servicesHeading, locale)
  const servicesList = tAbout(aboutPage.servicesList, locale)
  const correctionHeading = tAbout(aboutPage.correctionHeading, locale)
  const correctionText = tAbout(aboutPage.correctionText, locale)

  const lines: string[] = [
    `# ${title}`,
    '',
    `> ${intro}`,
    '',
    `- **Canonical URL:** ${markdownCanonical('/about', urlLocale)}`,
    ...[markdownLanguageVersions('/about')].filter((line): line is string => Boolean(line)),
    `- **Meta Description:** ${metaDesc}`,
    `- **Official Name:** Erythro.ai`,
    `- **Location:** Eilat, Israel`,
    `- **Operating Languages:** English, Russian, Hebrew`,
    `- **Contact Email:** ${content.siteSettings.email || 'order@erythro.ai'}`,
    `- **Contact Phone:** ${content.siteSettings.phone || '+972 50 530 83 05'}`,
    '',
    `## ${factsHeading}`,
    `- **Specialization:** High-performance web development, brand identity, AI automation, and custom CMS solutions.`,
    `- **Tech Stack:** Next.js, React, TypeScript, Payload CMS, PostgreSQL, Tailwind CSS, GSAP, Node.js.`,
    `- **AI Integration:** AI agent architectures, automated lead workflows, knowledge bases, LLM readiness (llms.txt, schema, structured data).`,
    '',
    `## ${servicesHeading}`,
    `${servicesList}`,
    '',
    `- [Design & Branding](${SITE_URL}/services/design-branding)`,
    `- [Web Development](${SITE_URL}/services/development)`,
    `- [Project Management & Strategy](${SITE_URL}/services/management)`,
    `- [AI Automation & Agents](${SITE_URL}/services/ai-automation)`,
    '',
    `## ${correctionHeading}`,
    `${correctionText}`,
    '',
    `- Contact: [${content.siteSettings.email || 'order@erythro.ai'}](mailto:${content.siteSettings.email || 'order@erythro.ai'})`,
    `- [Visit Contacts Page](${SITE_URL}/contacts)`,
  ]

  return lines.join('\n').trim() + '\n'
}

async function generateContactsMarkdown(
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string> {
  const content = await getCachedSiteContent()
  const title = tContacts(contactsPage.title, locale)
  const intro = tContacts(contactsPage.intro, locale)
  const metaDesc = tContacts(contactsPage.metaDescription, locale)

  const lines: string[] = [
    `# ${title} — Erythro.ai`,
    '',
    `> ${intro}`,
    '',
    `- **Canonical URL:** ${markdownCanonical('/contacts', urlLocale)}`,
    ...[markdownLanguageVersions('/contacts')].filter((line): line is string => Boolean(line)),
    `- **Description:** ${metaDesc}`,
    '',
    `## Direct Contact Methods`,
    `- **General Inquiries & Orders:** [${content.siteSettings.emailContacts || content.siteSettings.email || 'order@erythro.ai'}](mailto:${content.siteSettings.emailContacts || content.siteSettings.email || 'order@erythro.ai'})`,
    `- **Legal & Privacy Contact:** [${content.siteSettings.emailLegal || 'erythro.ai@gmail.com'}](mailto:${content.siteSettings.emailLegal || 'erythro.ai@gmail.com'})`,
    `- **Phone:** ${content.siteSettings.phone || '+972 50 530 83 05'}`,
    `- **Office Location:** Eilat, Israel`,
  ]

  if (content.siteSettings.telegram) {
    lines.push(`- **Telegram:** ${content.siteSettings.telegram}`)
  }
  if (content.siteSettings.facebook) {
    lines.push(`- **Facebook:** ${content.siteSettings.facebook}`)
  }

  lines.push('')
  lines.push(`## Business Response Commitment`)
  lines.push(`We review incoming briefs and inquiries within one business day. Initial project estimates, technical consultations, and AI audits are available on request.`)
  lines.push('')
  lines.push(`- [Request Free AI & Website Audit](${SITE_URL}/audit)`)
  lines.push(`- [View Our Portfolio](${SITE_URL}/portfolio)`)

  return lines.join('\n').trim() + '\n'
}

/** URL of a site page for a reader of a `urlLocale` page: that language when live, else EN. */
function markdownSiteUrl(path: string, urlLocale: SupportedLocale): string {
  return markdownCanonical(path, liveLocalesForPath(path).includes(urlLocale) ? urlLocale : DEFAULT_LOCALE)
}

/**
 * @param urlLocale language of the index URL: RU/HE list only their translated posts (§3.7) and
 *   count pages from them.
 */
async function generateBlogIndexMarkdown(
  locale: SupportedLocale,
  page = 1,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string> {
  const published = await getCachedPublishedBlogPosts()
  const all = blogPostsForLocale(published, urlLocale)
  const { items: posts, page: safePage, totalPages } = sliceBlogPage(all, page)
  const indexPath = blogIndexHref(safePage)
  const lines: string[] = [
    `# ${tBlog(blogUi.indexTitle, locale)} — Erythro.ai`,
    '',
    `> ${tBlog(blogUi.indexDescription, locale)}`,
    '',
    `- **Canonical URL:** ${markdownCanonical(indexPath, urlLocale)}`,
    ...[markdownLanguageVersions(indexPath, blogIndexLiveLocales(published, safePage))].filter(
      (line): line is string => Boolean(line),
    ),
    `- **RSS:** ${blogRssUrl(urlLocale)}`,
    `- **Organization:** ${SITE_URL}/#organization`,
  ]
  if (totalPages > 1) {
    lines.push(
      `- **Page:** ${safePage} / ${totalPages}`,
    )
  }
  lines.push('')

  if (!all.length) {
    lines.push(`## ${tBlog(blogUi.emptyTitle, locale)}`)
    lines.push(tBlog(blogUi.emptyBody, locale))
    lines.push('')
    lines.push(`- [AI Website Audit](${SITE_URL}/audit)`)
    lines.push(`- [About Erythro.ai](${markdownSiteUrl('/about', urlLocale)})`)
    return lines.join('\n').trim() + '\n'
  }

  lines.push(`## Published posts`)
  lines.push('')
  for (const post of posts) {
    const title = tBlog(post.title, locale)
    const excerpt = tBlog(post.excerpt, locale)
    const date = formatBlogDate(post.publishedAt, locale)
    lines.push(`### [${title}](${markdownCanonical(`/blog/${post.slug}`, urlLocale)})`)
    if (date) lines.push(`- **Published:** ${date}`)
    if (excerpt) lines.push(`- **Summary:** ${excerpt}`)
    if (post.tags.length) lines.push(`- **Tags:** ${post.tags.join(', ')}`)
    lines.push('')
  }

  if (totalPages > 1) {
    lines.push(`## Pages`)
    for (let p = 1; p <= totalPages; p++) {
      const href = markdownCanonical(blogIndexHref(p), urlLocale)
      lines.push(`- [${tBlog(blogUi.pageMetaSuffix, locale)} ${p}](${href})${p === safePage ? ' (current)' : ''}`)
    }
    lines.push('')
  }

  lines.push(`## Related`)
  lines.push(`- [AI Website Audit](${SITE_URL}/audit)`)
  lines.push(`- [About / Brand Facts](${markdownSiteUrl('/about', urlLocale)})`)
  lines.push(`- [Portfolio](${markdownSiteUrl('/portfolio', urlLocale)})`)

  return lines.join('\n').trim() + '\n'
}

async function generateBlogPostMarkdown(
  slug: string,
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string | null> {
  const post = await getBlogPostBySlug(slug)
  if (!post) return null
  // §3.7: `/ru/blog/{slug}` without RU copy 404s, like its HTML.
  if (!blogPostLocales(post).includes(urlLocale)) return null
  const path = `/blog/${post.slug}`

  const title = tBlog(post.title, locale)
  const excerpt = tBlog(post.excerpt, locale)
  const body = blogBodyPlain(post, locale)
  const published = formatBlogDate(post.publishedAt, locale)
  const updated = formatBlogDate(post.updatedAt, locale)

  const lines: string[] = [
    `# ${title}`,
    '',
    excerpt ? `> ${excerpt}` : '',
    '',
    `- **Canonical URL:** ${markdownCanonical(path, urlLocale)}`,
    ...[markdownLanguageVersions(path, blogPostLiveLocales(post))].filter(
      (line): line is string => Boolean(line),
    ),
    `- **Publisher:** Erythro.ai (${SITE_URL}/#organization)`,
    `- **Author:** Erythro.ai`,
  ]
  if (published) lines.push(`- **Published:** ${published}`)
  if (updated) lines.push(`- **Updated:** ${updated}`)
  if (post.tags.length) lines.push(`- **Keywords:** ${post.tags.join(', ')}`)
  lines.push('')

  if (body) {
    lines.push(`## Article`)
    lines.push('')
    lines.push(body)
    lines.push('')
  }

  if (post.faq?.items?.length) {
    lines.push(formatPageFaqBlock(post.faq, locale))
  }

  if (post.relatedLinks.length) {
    lines.push(`## ${tBlog(blogUi.relatedHeading, locale)}`)
    for (const raw of post.relatedLinks) {
      const link = { ...raw, href: localizeBlogHref(raw.href, urlLocale, locale) }
      const href = link.href.startsWith('http') ? link.href : `${SITE_URL}${link.href.startsWith('/') ? '' : '/'}${link.href}`
      lines.push(`- [${tBlog(link.label, locale)}](${href})`)
    }
    lines.push('')
  }

  lines.push(`## Site`)
  lines.push(`- [Blog index](${markdownSiteUrl('/blog', urlLocale)})`)
  lines.push(`- [AI Website Audit](${SITE_URL}/audit)`)
  lines.push(`- [About](${markdownSiteUrl('/about', urlLocale)})`)
  lines.push(`- [llms.txt](${SITE_URL}/llms.txt)`)

  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim() + '\n'
}

/**
 * Link to a portfolio case for a reader of a `urlLocale` page: its own language version when it is
 * live and translated (§3.7), otherwise the EN URL.
 */
function portfolioProjectUrl(
  project: Parameters<typeof portfolioProjectLocales>[0] & { slug: string },
  urlLocale: SupportedLocale,
): string {
  const path = `/portfolio/${project.slug}`
  const live = liveItemLocales(path, portfolioProjectLocales(project))
  return markdownCanonical(path, live.includes(urlLocale) ? urlLocale : DEFAULT_LOCALE)
}

async function generatePortfolioIndexMarkdown(
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string> {
  const [projects, categories] = await Promise.all([
    getCachedPortfolioProjects(),
    getCachedPortfolioCategories(),
  ])

  const lines: string[] = [
    `# Portfolio & Case Studies — Erythro.ai`,
    '',
    `> Projects built end-to-end — AI agents, web applications, CRM systems, brand identities, and digital products by Erythro.ai.`,
    '',
    `- **Canonical URL:** ${markdownCanonical('/portfolio', urlLocale)}`,
    ...[markdownLanguageVersions('/portfolio')].filter((line): line is string => Boolean(line)),
    '',
    `## Categories`,
  ]

  for (const cat of categories) {
    const label = cat.label[locale] || cat.label.en
    lines.push(`- **${label}** (\`${cat.id}\`)`)
  }

  lines.push('')
  lines.push(`## Selected Projects`)
  lines.push('')

  for (const project of projects) {
    const title = project.title[locale] || project.title.en
    const catLabel = project.categoryLabel[locale] || project.categoryLabel.en
    const summary = project.summary[locale] || project.summary.en
    const desc = project.description[locale] || project.description.en
    const link = portfolioProjectUrl(project, urlLocale)

    lines.push(`### [${title}](${link})`)
    lines.push(`- **Category:** ${catLabel}`)
    if (project.client) lines.push(`- **Client:** ${project.client}`)
    if (project.date) lines.push(`- **Date:** ${project.date}`)
    if (project.stack?.length) lines.push(`- **Tech Stack:** ${project.stack.join(', ')}`)
    if (project.tags?.length) lines.push(`- **Tags:** ${project.tags.join(', ')}`)
    if (summary) lines.push(`- **Summary:** ${summary}`)
    if (desc) lines.push(`- **Overview:** ${desc}`)
    if (project.link) lines.push(`- **Live Site:** ${project.link}`)
    lines.push(`- [Read complete case study](${link})`)
    lines.push('')
  }

  return lines.join('\n').trim() + '\n'
}

async function generatePortfolioProjectMarkdown(
  slug: string,
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string | null> {
  const project = await getPortfolioProjectBySlug(slug)
  if (!project) return null
  const path = `/portfolio/${project.slug}`
  const translated = portfolioProjectLocales(project)
  // §3.7: `/ru/portfolio/{slug}` without RU copy 404s, like its HTML.
  if (!translated.includes(urlLocale)) return null

  const title = project.title[locale] || project.title.en
  const catLabel = project.categoryLabel[locale] || project.categoryLabel.en
  const summary = project.summary[locale] || project.summary.en
  const subtitle = project.subtitle ? project.subtitle[locale] || project.subtitle.en : ''
  const desc = project.description[locale] || project.description.en

  const lines: string[] = [
    `# ${title} — Case Study`,
    '',
    `> ${summary || desc}`,
    '',
    `- **Canonical URL:** ${markdownCanonical(path, urlLocale)}`,
    markdownLanguageVersions(path, liveItemLocales(path, translated)) ?? '',
    `- **Category:** ${catLabel}`,
    project.client ? `- **Client:** ${project.client}` : '',
    project.date ? `- **Date:** ${project.date}` : '',
    project.link ? `- **Live Project:** ${project.link}` : '',
    project.stack?.length ? `- **Tech Stack:** ${project.stack.join(', ')}` : '',
    project.tags?.length ? `- **Tags:** ${project.tags.join(', ')}` : '',
  ].filter(Boolean)

  lines.push('')

  if (subtitle) {
    lines.push(`## Overview`)
    lines.push(subtitle)
    lines.push('')
  }

  if (desc && desc !== summary) {
    lines.push(desc)
    lines.push('')
  }

  if (Array.isArray(project.body) && project.body.length) {
    for (const section of project.body) {
      const heading = section.heading ? section.heading[locale] || section.heading.en : ''
      if (heading) {
        lines.push(`## ${heading}`)
        lines.push('')
      }
      const paragraphs = section.paragraphs[locale] || section.paragraphs.en || []
      for (const p of paragraphs) {
        if (p.trim()) {
          lines.push(p.trim())
          lines.push('')
        }
      }
    }
  }

  lines.push(`## Next Steps`)
  lines.push(`- [View all case studies](${markdownCanonical('/portfolio', urlLocale)})`)
  lines.push(`- [Discuss your project with us](${SITE_URL}/contacts)`)

  return lines.join('\n').trim() + '\n'
}

async function generateServicesIndexMarkdown(locale: SupportedLocale): Promise<string> {
  const services = await getCachedServicePages()

  const lines: string[] = [
    `# Services — Erythro.ai`,
    '',
    `> End-to-end digital services: design & branding, full-stack web development, product management, and custom AI agent automation.`,
    '',
    `- **Canonical URL:** ${SITE_URL}/services`,
    '',
    `## Available Services`,
    '',
  ]

  for (const s of services) {
    const title = tLocale(s.title, locale)
    const summary = tLocale(s.summary, locale)
    const features = tLocaleList(s.features, locale)
    const link = `${SITE_URL}/services/${s.slug}`

    lines.push(`### [${title}](${link})`)
    if (summary) lines.push(`*${summary}*`)
    lines.push('')
    if (features.length) {
      lines.push(`**Key capabilities:**`)
      for (const f of features) {
        lines.push(`- ${f}`)
      }
    }
    lines.push(`- [Explore service & offerings](${link})`)
    lines.push('')
  }

  return lines.join('\n').trim() + '\n'
}

async function generateServiceDetailMarkdown(
  slug: string,
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string | null> {
  const service = await getServicePageBySlug(slug)
  if (!service) return null
  const path = `/services/${service.slug}`
  const translated = serviceLocales(service)
  // §3.7: `/ru/services/{slug}` without RU copy 404s, like its HTML.
  if (!translated.includes(urlLocale)) return null

  const title = tLocale(service.title, locale)
  const summary = tLocale(service.summary, locale)
  const descriptions = tLocaleList(service.description, locale)
  const features = tLocaleList(service.features, locale)
  const currencySymbol = service.currency === 'ILS' ? '₪' : service.currency === 'EUR' ? '€' : '$'

  const lines: string[] = [
    `# ${title} — Erythro.ai`,
    '',
    `> ${summary}`,
    '',
    `- **Canonical URL:** ${markdownCanonical(path, urlLocale)}`,
    ...[markdownLanguageVersions(path, liveItemLocales(path, translated))].filter(
      (line): line is string => Boolean(line),
    ),
    '',
  ]

  if (descriptions.length) {
    lines.push(`## About this service`)
    for (const d of descriptions) {
      lines.push(d)
      lines.push('')
    }
  }

  if (features.length) {
    lines.push(`## What we do`)
    for (const f of features) {
      lines.push(`- ${f}`)
    }
    lines.push('')
  }

  if (service.offerings?.length) {
    lines.push(`## Packages & Offerings`)
    lines.push('')
    for (const o of service.offerings) {
      const name = tLocale(o.name, locale)
      const desc = o.description ? tLocale(o.description, locale) : ''
      const prefix = o.pricePrefix ? tLocale(o.pricePrefix, locale) : ''
      const priceText = isPriceOnRequest(o.price)
        ? priceOnRequestLabel(locale)
        : o.price
          ? `${prefix ? prefix + ' ' : ''}${currencySymbol}${o.price}`
          : ''

      lines.push(`### ${name}${priceText ? ` (${priceText})` : ''}`)
      if (desc) lines.push(`${desc}`)
      lines.push('')
    }
  }

  const faqBlock = service.faq
  const faqMarkdown = faqBlock
    ? formatPageFaqBlock(faqBlock, locale)
    : formatPageFaqMarkdown(service.slug, locale)
  if (faqMarkdown) {
    lines.push(faqMarkdown.trimEnd())
    lines.push('')
  }

  lines.push(`## Start a project`)
  lines.push(`Ready to start or need a custom consultation?`)
  lines.push(`- [Contact us](${SITE_URL}/contacts)`)
  lines.push(`- [Request free audit](${SITE_URL}/audit)`)
  lines.push(`- [View other services](${SITE_URL}/services)`)

  return lines.join('\n').trim() + '\n'
}

async function generateLegalMarkdown(
  pageId: LegalPageId,
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string | null> {
  const page = await getCachedLegalPage(pageId)
  if (!page) return null

  const title = tLegal(page.title, locale)
  const metaDesc = tLegal(page.metaDescription, locale)
  const intro = tLegal(page.intro, locale)
  const closing = page.closing ? tLegal(page.closing, locale) : ''

  const lines: string[] = [
    `# ${title} — Erythro.ai`,
    '',
    `> ${metaDesc || intro}`,
    '',
    `- **Canonical URL:** ${markdownCanonical(`/${page.slug}`, urlLocale)}`,
    ...[markdownLanguageVersions(`/${page.slug}`)].filter((line): line is string => Boolean(line)),
    page.updatedAt ? `- **Effective Date:** ${page.updatedAt}` : '',
    '',
  ].filter(Boolean)

  if (intro) {
    lines.push(intro)
    lines.push('')
  }

  if (Array.isArray(page.sections)) {
    for (const s of page.sections) {
      const heading = tLegal(s.heading, locale)
      if (heading) {
        lines.push(`## ${heading}`)
        lines.push('')
      }

      const paragraphs = s.paragraphs[locale] || s.paragraphs.en || []
      for (const p of paragraphs) {
        if (p.trim()) {
          lines.push(p.trim())
          lines.push('')
        }
      }

      if (s.bullets) {
        const bullets = s.bullets[locale] || s.bullets.en || []
        for (const b of bullets) {
          if (b.trim()) lines.push(`- ${b.trim()}`)
        }
        lines.push('')
      }
    }
  }

  if (closing) {
    lines.push(`## Contact`)
    lines.push(closing)
    lines.push('')
  }

  return lines.join('\n').trim() + '\n'
}

function generateAuditMarkdownStub(
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const faq = formatPageFaqMarkdown('audit', locale)
  return [
    `# AI & Website Audit — Erythro.ai`,
    '',
    `> Commercial QA audit on five scales: Speed & Mobile UX, Lead gen & Forms, SEO & Visibility, Security & Stability, AI Visibility & Brand Discovery.`,
    '',
    `- **Canonical URL:** ${markdownCanonical('/audit', urlLocale)}`,
    ...[markdownLanguageVersions('/audit')].filter((line): line is string => Boolean(line)),
    `- **Contact:** [order@erythro.ai](mailto:order@erythro.ai) · [Contacts](${markdownCanonical('/contacts', urlLocale)})`,
    '',
    faq,
  ]
    .join('\n')
    .trim()
    .concat('\n')
}

async function generateOrderPlanMarkdown(
  slug: string,
  locale: SupportedLocale,
  urlLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<string | null> {
  const plan = await getOrderPlanBySlug(slug)
  if (!plan) return null

  const cardTitle = plan.card.title[locale] || plan.card.title.en
  const currencySymbol = plan.card.currency === 'ILS' ? '₪' : plan.card.currency === 'EUR' ? '€' : '$'
  const pricePrefix = plan.card.pricePrefix ? plan.card.pricePrefix[locale] || plan.card.pricePrefix.en : ''
  const priceOnRequest = isPriceOnRequest(plan.card.price)
  const basePrice = priceOnRequest
    ? priceOnRequestLabel(locale)
    : `${pricePrefix ? pricePrefix + ' ' : ''}${currencySymbol}${plan.card.price}`
  const subtitle = plan.subtitle ? plan.subtitle[locale] || plan.subtitle.en : ''
  const includes = plan.includes ? plan.includes[locale] || plan.includes.en : ''

  const lines: string[] = [
    `# Order Plan: ${cardTitle} — Erythro.ai`,
    '',
    `> **Base Price:** ${basePrice}`,
    '',
    `- **Canonical URL:** ${markdownCanonical(`/order/${plan.slug}`, urlLocale)}`,
    ...[markdownLanguageVersions(`/order/${plan.slug}`)].filter((line): line is string => Boolean(line)),
  ]

  if (subtitle) {
    lines.push(`- **Overview:** ${subtitle}`)
  }

  lines.push('')

  if (includes) {
    lines.push(`## What is Included`)
    lines.push(includes)
    lines.push('')
  }

  if (plan.card.features?.length) {
    lines.push(`## Core Deliverables & Features`)
    for (const f of plan.card.features) {
      const label = f.label?.[locale] || f.label?.en || ''
      const val = f.value?.[locale] || f.value?.en || ''
      if (label && val) {
        lines.push(`- **${label}:** ${val}`)
      } else if (label || val) {
        lines.push(`- ${label || val}`)
      }
    }
    lines.push('')
  }

  if (!priceOnRequest && plan.periods?.length) {
    lines.push(`## Commitment Periods & Discounts`)
    for (const p of plan.periods) {
      const plabel = p.label[locale] || p.label.en
      const discount = p.discountPercent > 0 ? ` (${p.discountPercent}% discount)` : ''
      lines.push(`- **${plabel}:** ${p.months} month(s)${discount}`)
    }
    lines.push('')
  }

  if (!priceOnRequest && plan.addons?.length) {
    lines.push(`## Optional Add-ons`)
    for (const a of plan.addons) {
      const aname = a.name[locale] || a.name.en
      const adesc = a.description ? a.description[locale] || a.description.en : ''
      const aprice = a.price ? a.price[locale] || a.price.en : ''
      lines.push(`### ${aname}${aprice ? ` — ${aprice}` : ''}`)
      if (adesc) lines.push(`${adesc}`)
      if (a.full) {
        const full = a.full[locale] || a.full.en
        if (full) lines.push(full)
      }
      lines.push('')
    }
  }

  lines.push(`## How to Order`)
  lines.push(`Contact us directly to order this plan or customize features:`)
  lines.push(`- **Email:** [order@erythro.ai](mailto:order@erythro.ai)`)
  lines.push(`- **Phone:** +972 50 530 83 05`)
  lines.push(`- [Contacts page](${SITE_URL}/contacts)`)

  return lines.join('\n').trim() + '\n'
}

function generateNotFoundMarkdown(pathname: string, _locale: SupportedLocale): string {
  return [
    `# 404 - Not Found`,
    '',
    `The requested page \`${pathname}\` was not found on Erythro.ai.`,
    '',
    `## Canonical Resources`,
    `- [Home](${SITE_URL}/)`,
    `- [About & Brand Facts](${SITE_URL}/about)`,
    `- [Services](${SITE_URL}/services)`,
    `- [Portfolio](${SITE_URL}/portfolio)`,
    `- [AI & Website Audit](${SITE_URL}/audit)`,
    `- [Contacts](${SITE_URL}/contacts)`,
    `- [LLMs Guide](${SITE_URL}/llms.txt)`,
    '',
  ].join('\n')
}
