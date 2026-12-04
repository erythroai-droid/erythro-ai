/**
 * Locale URL routing — Phase 3: about, contacts, privacy, terms, accessibility in RU/HE.
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 3».
 */
import { afterEach, describe, expect, it } from 'vitest'
import { withLocaleVersions } from '@/app/sitemap'
import { localePageMetadata } from '@/lib/localePageMetadata'
import { liveLocalesForPath, localeProxyDecision, localeSwitchTarget } from '@/lib/localeRoutes'
import { generateMarkdownForRoute } from '@/lib/markdownNegotiation'
import { buildLlmsTxt } from '@/lib/llmsTxt'

const PAGES = ['/about', '/contacts', '/privacy', '/terms', '/accessibility'] as const

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
afterEach(() => setFlag(prevBaked))

describe('routing', () => {
  it('flag on: the static pages are live in RU/HE, service paths are not', () => {
    setFlag('ru,he')
    for (const path of PAGES) {
      expect(liveLocalesForPath(path)).toEqual(['en', 'ru', 'he'])
      expect(localeProxyDecision(`/ru${path}`)).toEqual({ type: 'pass' })
      expect(localeProxyDecision(`/he${path}`)).toEqual({ type: 'pass' })
    }
    // Phase 6: audit + checkout are live too; service paths inside them are not
    expect(localeProxyDecision('/ru/audit')).toEqual({ type: 'pass' })
    expect(localeProxyDecision('/ru/audit/report/1').type).toBe('not-found')
    expect(localeProxyDecision('/he/order/audit-pro')).toEqual({ type: 'pass' })
  })

  it('flag off: still 404, EN only', () => {
    setFlag(undefined)
    for (const path of PAGES) {
      expect(liveLocalesForPath(path)).toEqual(['en'])
      expect(localeProxyDecision(`/ru${path}`).type).toBe('not-found')
    }
  })

  it('language switcher moves between the language versions of the same page', () => {
    setFlag('ru,he')
    expect(localeSwitchTarget('/about', 'he')).toBe('/he/about')
    expect(localeSwitchTarget('/ru/privacy', 'en')).toBe('/privacy')
    expect(localeSwitchTarget('/he/contacts', 'ru')).toBe('/ru/contacts')
  })
})

describe('localePageMetadata', () => {
  const input = { path: '/about', title: 'About Erythro.ai | Erythro.ai', description: 'd' }

  it('flag off: relative canonical, no hreflang, no og:locale (as before Phase 3)', () => {
    setFlag(undefined)
    const meta = localePageMetadata({ ...input, locale: 'en' })
    expect(meta.alternates).toEqual({ canonical: '/about' })
    expect(meta.openGraph).toMatchObject({ url: 'https://erythro.ai/about', type: 'website' })
    expect(meta.openGraph).not.toHaveProperty('locale')
    expect(meta.openGraph).not.toHaveProperty('alternateLocale')
    expect((meta.openGraph as { images: unknown[] }).images).toHaveLength(1)
  })

  it('flag on: self canonical + full hreflang + og:locale(+alternate)', () => {
    setFlag('ru,he')
    const meta = localePageMetadata({ ...input, locale: 'he' })
    expect(meta.alternates).toEqual({
      canonical: 'https://erythro.ai/he/about',
      languages: {
        en: 'https://erythro.ai/about',
        ru: 'https://erythro.ai/ru/about',
        he: 'https://erythro.ai/he/about',
        'x-default': 'https://erythro.ai/about',
      },
    })
    expect(meta.openGraph).toMatchObject({
      url: 'https://erythro.ai/he/about',
      locale: 'he_IL',
      alternateLocale: ['en_US', 'ru_RU'],
    })
  })
})

describe('sitemap', () => {
  it('flag on: every static page gets en/ru/he entries with the hreflang set', () => {
    setFlag('ru,he')
    const out = withLocaleVersions(PAGES.map((path) => ({ path, priority: 0.5 })))
    expect(out).toHaveLength(PAGES.length * 3)
    const privacy = out.filter((row) => row.url.endsWith('/privacy'))
    expect(privacy.map((row) => row.url)).toEqual([
      'https://erythro.ai/privacy',
      'https://erythro.ai/ru/privacy',
      'https://erythro.ai/he/privacy',
    ])
    for (const row of privacy) {
      expect(row.alternates?.languages).toMatchObject({
        en: 'https://erythro.ai/privacy',
        'x-default': 'https://erythro.ai/privacy',
      })
    }
  })
})

describe('markdown negotiation', () => {
  it('flag on: /ru/about and /he/privacy are in the URL language and canonical to themselves', async () => {
    setFlag('ru,he')
    const about = await generateMarkdownForRoute('/ru/about', 'en')
    expect(about.status).toBe(200)
    expect(about.markdown).toContain('# О компании Erythro.ai')
    expect(about.markdown).toContain('- **Canonical URL:** https://erythro.ai/ru/about')
    expect(about.markdown).toContain('**Language versions:**')

    const privacy = await generateMarkdownForRoute('/he/privacy', 'ru')
    expect(privacy.status).toBe(200)
    expect(privacy.markdown).toContain('- **Canonical URL:** https://erythro.ai/he/privacy')

    const en = await generateMarkdownForRoute('/contacts', 'ru')
    expect(en.markdown).toContain('- **Canonical URL:** https://erythro.ai/contacts')
  }, 30_000)

  it('flag off: /ru/about is 404, EN unchanged', async () => {
    setFlag(undefined)
    expect((await generateMarkdownForRoute('/ru/about', 'ru')).status).toBe(404)
    const en = await generateMarkdownForRoute('/about', 'en')
    expect(en.markdown).toContain('- **Canonical URL:** https://erythro.ai/about')
    expect(en.markdown).not.toContain('Language versions')
  }, 30_000)
})

describe('llms.txt', () => {
  it('lists About and Contacts next to each language home', () => {
    setFlag('ru,he')
    const body = buildLlmsTxt()
    expect(body).toContain(
      '- [Русский](https://erythro.ai/ru): Главная страница на русском · [О компании](https://erythro.ai/ru/about) · [Контакты](https://erythro.ai/ru/contacts)',
    )
    expect(body).toContain('[About](https://erythro.ai/about) · [Contacts](https://erythro.ai/contacts)')
  })
})
