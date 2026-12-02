/**
 * Locale URL routing — Phase 4: services + portfolio in RU/HE, per-item translations (§3.7).
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 4».
 */
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import type { PortfolioProject } from '@/lib/portfolioProjects'
import type { ServicePage } from '@/lib/servicePages'

const pathnameRef = { current: '/' }
vi.mock('next/navigation', () => ({
  usePathname: () => pathnameRef.current,
}))
vi.mock('next/link', () => ({
  default: React.forwardRef<HTMLAnchorElement, { href: unknown; children?: React.ReactNode }>(
    function MockLink({ href, children, ...rest }, ref) {
      return React.createElement('a', { ...rest, href: String(href), ref }, children)
    },
  ),
}))

function project(slug: string, locales: string[]): PortfolioProject {
  const text = (label: string) =>
    Object.fromEntries(['en', 'ru', 'he'].map((l) => [l, locales.includes(l) ? `${label} ${l}` : '']))
  return {
    id: slug,
    slug,
    title: text(`Title ${slug}`),
    category: 'websites' as PortfolioProject['category'],
    categoryLabel: { en: 'Websites', ru: 'Сайты', he: 'אתרים' },
    description: text(`Description ${slug}`),
    // The CMS mapper fills a missing summary with the EN one — mimic it.
    summary: Object.fromEntries(
      ['en', 'ru', 'he'].map((l) => [l, `Summary ${slug} ${locales.includes(l) ? l : 'en'}`]),
    ),
    tags: [],
    image: '/x.png',
    date: '2026',
    stack: [],
    client: 'Client',
    hero: { type: 'image', src: '/x.png' },
    body: [],
  }
}

const FULL = project('ember', ['en', 'ru', 'he'])
const HALF = project('half-case', ['en', 'he'])

const SERVICE = {
  id: '2',
  slug: 'development',
  title: { en: 'Development', ru: 'Разработка', he: 'פיתוח' },
  summary: { en: 'We build', ru: 'Мы делаем', he: 'אנחנו בונים' },
  hero: { type: 'image', src: '/s.png' },
  description: { en: ['d'], ru: ['д'], he: ['ד'] },
  features: { en: [], ru: [], he: [] },
  offerings: [],
} as unknown as ServicePage

vi.mock('@/lib/cmsPages', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cmsPages')>()
  return {
    ...actual,
    getCachedPortfolioProjects: async () => [FULL, HALF],
    getCachedPortfolioCategories: async () => [],
    getPortfolioProjectBySlug: async (slug: string) => [FULL, HALF].find((p) => p.slug === slug),
    getCachedServicePages: async () => [SERVICE],
    getServicePageBySlug: async (slug: string) => (slug === SERVICE.slug ? SERVICE : undefined),
  }
})

const { liveItemLocales, itemLinkLocale, ownText, portfolioProjectLocales, serviceLocales } =
  await import('@/lib/localeContent')
const { liveLocalesForPath, localeProxyDecision, localeSwitchTarget, routeHref } = await import(
  '@/lib/localeRoutes'
)
const { localePageMetadata } = await import('@/lib/localePageMetadata')
const { withLocaleVersions } = await import('@/app/sitemap')
const { generateMarkdownForRoute } = await import('@/lib/markdownNegotiation')
const { buildLlmsTxt } = await import('@/lib/llmsTxt')
const { RelatedCases } = await import('@/components/RelatedLinks')

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
afterEach(() => {
  setFlag(prevBaked)
  cleanup()
})

describe('routing', () => {
  it('flag on: services and portfolio pass the proxy in RU/HE', () => {
    setFlag('ru,he')
    for (const path of ['/services/development', '/portfolio', '/portfolio/ember']) {
      expect(liveLocalesForPath(path)).toEqual(['en', 'ru', 'he'])
      expect(localeProxyDecision(`/ru${path}`)).toEqual({ type: 'pass' })
      expect(localeProxyDecision(`/he${path}`)).toEqual({ type: 'pass' })
    }
    expect(localeProxyDecision('/ru/order/audit-pro')).toEqual({ type: 'pass' })
    expect(localeSwitchTarget('/portfolio/ember', 'he')).toBe('/he/portfolio/ember')
    expect(localeSwitchTarget('/ru/services/development', 'en')).toBe('/services/development')
    expect(routeHref('ru', '/portfolio')).toBe('/ru/portfolio')
  })

  it('flag off: still 404, EN only', () => {
    setFlag(undefined)
    expect(localeProxyDecision('/ru/portfolio').type).toBe('not-found')
    expect(localeProxyDecision('/he/services/development').type).toBe('not-found')
    expect(liveLocalesForPath('/portfolio/ember')).toEqual(['en'])
  })
})

describe('per-item translations (§3.7)', () => {
  it('portfolio case: EN always, RU/HE only with own title + description', () => {
    expect(portfolioProjectLocales(FULL)).toEqual(['en', 'ru', 'he'])
    expect(portfolioProjectLocales(HALF)).toEqual(['en', 'he'])
    expect(
      portfolioProjectLocales({ title: { en: 'T', ru: 'Т' }, description: { en: 'D', ru: '  ' } }),
    ).toEqual(['en'])
  })

  it('service: title + summary', () => {
    expect(serviceLocales(SERVICE)).toEqual(['en', 'ru', 'he'])
    expect(serviceLocales({ title: { en: 'A', he: 'א' }, summary: { en: 'B' } })).toEqual(['en'])
  })

  it('liveItemLocales = live URL ∩ translations', () => {
    setFlag('ru,he')
    expect(liveItemLocales('/portfolio/half-case', ['en', 'he'])).toEqual(['en', 'he'])
    setFlag('ru')
    expect(liveItemLocales('/portfolio/half-case', ['en', 'he'])).toEqual(['en'])
  })

  it('ownText never falls back to EN; itemLinkLocale sends readers of a missing language to EN', () => {
    expect(ownText({ en: 'x', ru: '' }, 'ru')).toBe('')
    expect(ownText({ en: 'x', ru: ' y ' }, 'ru')).toBe('y')
    expect(itemLinkLocale('ru', ['en', 'he'])).toBe('en')
    expect(itemLinkLocale('he', ['en', 'he'])).toBeUndefined()
    expect(itemLinkLocale('ru', undefined)).toBeUndefined()
  })
})

describe('links', () => {
  it('related cases stay in the URL language only when the case is translated', () => {
    setFlag('ru,he')
    pathnameRef.current = '/ru/services/development'
    const { container } = render(
      React.createElement(RelatedCases, {
        locale: 'ru',
        cases: [
          { slug: 'ember', title: FULL.title, locales: portfolioProjectLocales(FULL) },
          { slug: 'half-case', title: HALF.title, locales: portfolioProjectLocales(HALF) },
        ],
      }),
    )
    const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/ru/portfolio/ember', '/portfolio/half-case'])
  })
})

describe('metadata', () => {
  it('per-item live set: hreflang lists only translated versions', () => {
    setFlag('ru,he')
    const path = '/portfolio/half-case'
    const meta = localePageMetadata({
      path,
      locale: 'he',
      title: 't',
      description: 'd',
      ogType: 'article',
      ogImage: 'https://erythro.ai/og.png',
      ogImageAlt: 'Alt',
      liveLocales: liveItemLocales(path, portfolioProjectLocales(HALF)),
    })
    expect(meta.alternates).toEqual({
      canonical: 'https://erythro.ai/he/portfolio/half-case',
      languages: {
        en: 'https://erythro.ai/portfolio/half-case',
        he: 'https://erythro.ai/he/portfolio/half-case',
        'x-default': 'https://erythro.ai/portfolio/half-case',
      },
    })
    expect(meta.openGraph).toMatchObject({ type: 'article', locale: 'he_IL', alternateLocale: ['en_US'] })
    expect((meta.openGraph as { images: { alt: string }[] }).images[0].alt).toBe('Alt')
  })

  it('flag off: as before the phase (relative canonical, no hreflang)', () => {
    setFlag(undefined)
    const meta = localePageMetadata({
      path: '/services/development',
      locale: 'en',
      title: 'Development | Services | Erythro.ai',
      description: 'd',
      ogTitle: 'Development | Erythro.ai',
    })
    expect(meta.alternates).toEqual({ canonical: '/services/development' })
    expect(meta.openGraph).toMatchObject({
      title: 'Development | Erythro.ai',
      url: 'https://erythro.ai/services/development',
    })
    expect(meta.openGraph).not.toHaveProperty('locale')
  })
})

describe('sitemap', () => {
  it('flag on: untranslated languages get no URL and no hreflang', () => {
    setFlag('ru,he')
    const out = withLocaleVersions([
      { path: '/portfolio/half-case', priority: 0.7, locales: ['en', 'he'] },
      { path: '/portfolio/ember', priority: 0.7, locales: ['en', 'ru', 'he'] },
    ])
    expect(out.map((row) => row.url)).toEqual([
      'https://erythro.ai/portfolio/half-case',
      'https://erythro.ai/he/portfolio/half-case',
      'https://erythro.ai/portfolio/ember',
      'https://erythro.ai/ru/portfolio/ember',
      'https://erythro.ai/he/portfolio/ember',
    ])
    expect(out[0].alternates?.languages).not.toHaveProperty('ru')
    expect(out[0]).not.toHaveProperty('locales')
  })

  it('flag off: EN only', () => {
    setFlag(undefined)
    expect(
      withLocaleVersions([{ path: '/portfolio/ember', priority: 0.7, locales: ['en', 'ru', 'he'] }]),
    ).toEqual([{ url: 'https://erythro.ai/portfolio/ember', priority: 0.7 }])
  })
})

describe('markdown negotiation', () => {
  it('flag on: case + service in the URL language, canonical to themselves', async () => {
    setFlag('ru,he')
    const ru = await generateMarkdownForRoute('/ru/portfolio/ember', 'en')
    expect(ru.status).toBe(200)
    expect(ru.markdown).toContain('# Title ember ru — Case Study')
    expect(ru.markdown).toContain('- **Canonical URL:** https://erythro.ai/ru/portfolio/ember')
    expect(ru.markdown).toContain('**Language versions:**')
    expect(ru.markdown).toContain('(https://erythro.ai/ru/portfolio)')

    const service = await generateMarkdownForRoute('/he/services/development', 'ru')
    expect(service.status).toBe(200)
    expect(service.markdown).toContain('# פיתוח — Erythro.ai')
    expect(service.markdown).toContain('- **Canonical URL:** https://erythro.ai/he/services/development')
  }, 30_000)

  it('flag on: untranslated case 404s under its missing language; index links it to EN', async () => {
    setFlag('ru,he')
    expect((await generateMarkdownForRoute('/ru/portfolio/half-case', 'ru')).status).toBe(404)
    const he = await generateMarkdownForRoute('/he/portfolio/half-case', 'he')
    expect(he.status).toBe(200)
    expect(he.markdown).toContain('[English](https://erythro.ai/portfolio/half-case)')
    expect(he.markdown).not.toContain('/ru/portfolio/half-case')

    // No HTML /services index in any language → the prefixed markdown one 404s too; EN stays.
    expect((await generateMarkdownForRoute('/ru/services', 'ru')).status).toBe(404)
    expect((await generateMarkdownForRoute('/services', 'ru')).status).toBe(200)

    const index = await generateMarkdownForRoute('/ru/portfolio', 'ru')
    expect(index.markdown).toContain('- **Canonical URL:** https://erythro.ai/ru/portfolio')
    expect(index.markdown).toContain('(https://erythro.ai/ru/portfolio/ember)')
    expect(index.markdown).toContain('(https://erythro.ai/portfolio/half-case)')
  }, 30_000)

  it('flag off: /ru/portfolio is 404, EN unchanged', async () => {
    setFlag(undefined)
    expect((await generateMarkdownForRoute('/ru/portfolio', 'ru')).status).toBe(404)
    const en = await generateMarkdownForRoute('/portfolio/ember', 'en')
    expect(en.markdown).toContain('- **Canonical URL:** https://erythro.ai/portfolio/ember')
    expect(en.markdown).not.toContain('Language versions')
  }, 30_000)
})

describe('llms.txt', () => {
  it('lists Portfolio next to each language home', () => {
    setFlag('ru,he')
    const body = buildLlmsTxt()
    expect(body).toContain('[Портфолио](https://erythro.ai/ru/portfolio)')
    expect(body).toContain('[תיק עבודות](https://erythro.ai/he/portfolio)')
  })
})
