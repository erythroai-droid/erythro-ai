/**
 * Locale URL routing — Phase 2 (SEO signals for the home page):
 * sitemap alternates, llms.txt, WebPage JSON-LD, markdown negotiation, Link header, GA4.
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 2».
 */
import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import { withLocaleVersions } from '@/app/sitemap'
import { GET as robotsGet } from '@/app/robots.txt/route'
import { buildLlmsTxt, llmsLanguageSection } from '@/lib/llmsTxt'
import { buildWebPageSchema } from '@/lib/brandSchema'
import { HOMEPAGE_LINK_HEADER } from '@/lib/agentDiscovery'
import { isLiveHomePath, liveLocalesForPath, liveUrlLocale } from '@/lib/localeRoutes'
import { generateMarkdownForRoute } from '@/lib/markdownNegotiation'
import {
  PAGE_LANGUAGE_INLINE_EXPR,
  pageLanguageFor,
  readPageLanguageConfigParams,
} from '@/lib/analyticsPageLanguage'
import { siteOpenGraph } from '@/lib/siteMetadata'

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
afterEach(() => {
  setFlag(prevBaked)
  document.documentElement.removeAttribute('data-locale-lock')
  window.history.replaceState(null, '', '/')
})

describe('liveLocalesForPath / liveUrlLocale / isLiveHomePath', () => {
  it('only EN while the flag is off', () => {
    setFlag(undefined)
    expect(liveLocalesForPath('/')).toEqual(['en'])
    expect(liveUrlLocale('/')).toBe('en')
    expect(liveUrlLocale('/ru')).toBeNull()
    expect(isLiveHomePath('/')).toBe(true)
    expect(isLiveHomePath('/ru')).toBe(false)
  })

  it('home in every enabled locale; service paths stay EN-only', () => {
    setFlag('ru,he')
    expect(liveLocalesForPath('/')).toEqual(['en', 'ru', 'he'])
    expect(liveLocalesForPath('/he')).toEqual(['en', 'ru', 'he'])
    expect(liveLocalesForPath('/audit/report/1')).toEqual(['en'])
    expect(liveLocalesForPath('/api/contact')).toEqual(['en'])
    expect(liveUrlLocale('/he')).toBe('he')
    expect(liveUrlLocale('/en/audit')).toBe('en')
    expect(liveUrlLocale('/ru/audit/report/1')).toBeNull()
    expect(isLiveHomePath('/ru')).toBe(true)
    expect(isLiveHomePath('/en')).toBe(false)
    expect(isLiveHomePath('/ru/audit')).toBe(false)
  })

  it('respects a partial flag', () => {
    setFlag('he')
    expect(liveLocalesForPath('/')).toEqual(['en', 'he'])
    expect(isLiveHomePath('/ru')).toBe(false)
    expect(isLiveHomePath('/he')).toBe(true)
  })
})

describe('sitemap withLocaleVersions', () => {
  const rows = [
    { path: '/', priority: 1 },
    { path: '/unsubscribe', priority: 0.75 },
  ]

  it('flag off: EN URLs only, no alternates (unchanged)', () => {
    setFlag(undefined)
    expect(withLocaleVersions(rows)).toEqual([
      { url: 'https://erythro.ai', priority: 1 },
      { url: 'https://erythro.ai/unsubscribe', priority: 0.75 },
    ])
  })

  it('flag on: one entry per live home version, each with the full hreflang set', () => {
    setFlag('ru,he')
    const languages = {
      en: 'https://erythro.ai',
      ru: 'https://erythro.ai/ru',
      he: 'https://erythro.ai/he',
      'x-default': 'https://erythro.ai',
    }
    expect(withLocaleVersions(rows)).toEqual([
      { url: 'https://erythro.ai', priority: 1, alternates: { languages } },
      { url: 'https://erythro.ai/ru', priority: 1, alternates: { languages } },
      { url: 'https://erythro.ai/he', priority: 1, alternates: { languages } },
      { url: 'https://erythro.ai/unsubscribe', priority: 0.75 },
    ])
  })
})

describe('robots.txt', () => {
  it('does not block the language prefixes', async () => {
    const body = await robotsGet(new Request('https://erythro.ai/robots.txt')).text()
    expect(body).not.toMatch(/Disallow:\s*\/(ru|he)\b/)
    expect(body).toContain('Sitemap: https://erythro.ai/sitemap.xml')
  })
})

describe('llms.txt', () => {
  it('flag off: same text as the old static file, no language section', () => {
    setFlag(undefined)
    const body = buildLlmsTxt()
    expect(body.startsWith('# Erythro.ai\n\n> Erythro.ai is a digital agency')).toBe(true)
    expect(body).not.toContain('## Language versions')
    expect(body).toContain(
      '- [Homepage FAQ](https://erythro.ai/#faq): Frequently asked questions before a project starts\n\n## MCP & Agent Protocols',
    )
    expect(body.endsWith('Accessibility commitment and contact\n\n')).toBe(true)
  })

  it('flag on: lists the live home versions between the canonical pages and MCP', () => {
    setFlag('ru,he')
    const body = buildLlmsTxt()
    expect(body).toContain('## Language versions')
    expect(body).toContain('- [English](https://erythro.ai/)')
    expect(body).toContain('- [Русский](https://erythro.ai/ru)')
    expect(body).toContain('- [עברית](https://erythro.ai/he)')
    expect(body.indexOf('## Language versions')).toBeGreaterThan(body.indexOf('## Canonical pages'))
    expect(body.indexOf('## Language versions')).toBeLessThan(body.indexOf('## MCP & Agent Protocols'))
    expect(llmsLanguageSection(['en'])).toBe('')
  })
})

describe('buildWebPageSchema', () => {
  const translations = {
    en: 'https://erythro.ai',
    ru: 'https://erythro.ai/ru',
    he: 'https://erythro.ai/he',
    'x-default': 'https://erythro.ai',
  }

  it('EN home: own language, links its translations', () => {
    const schema = buildWebPageSchema({
      url: 'https://erythro.ai',
      name: 'Erythro.ai - digital agency',
      description: 'Digital agency',
      locale: 'en',
      translations,
    }) as Record<string, unknown>
    expect(schema['@id']).toBe('https://erythro.ai/#webpage')
    expect(schema.inLanguage).toBe('en')
    expect(schema.isPartOf).toEqual({ '@id': 'https://erythro.ai/#website' })
    expect(schema.workTranslation).toEqual([
      { '@id': 'https://erythro.ai/ru#webpage' },
      { '@id': 'https://erythro.ai/he#webpage' },
    ])
    expect(schema.translationOfWork).toBeUndefined()
  })

  it('HE home: language URL + translationOfWork → EN', () => {
    const schema = buildWebPageSchema({
      url: 'https://erythro.ai/he',
      name: 'Erythro.ai - סוכנות דיגיטל',
      description: 'סוכנות',
      locale: 'he',
      translations,
    }) as Record<string, unknown>
    expect(schema['@id']).toBe('https://erythro.ai/he#webpage')
    expect(schema.url).toBe('https://erythro.ai/he')
    expect(schema.inLanguage).toBe('he')
    expect(schema.translationOfWork).toEqual({ '@id': 'https://erythro.ai/#webpage' })
  })

  it('no translations while only EN is live', () => {
    const schema = buildWebPageSchema({
      url: 'https://erythro.ai',
      name: 'Erythro.ai',
      description: '',
      locale: 'en',
    }) as Record<string, unknown>
    expect(schema.workTranslation).toBeUndefined()
  })
})

describe('siteOpenGraph', () => {
  it('og:locale:alternate only for other live locales; none by default', () => {
    const base = { title: 't', description: 'd', url: '/he', ogImage: '/og.png' }
    expect(siteOpenGraph({ ...base, locale: 'he' })).not.toHaveProperty('alternateLocale')
    expect(
      siteOpenGraph({ ...base, locale: 'he', alternateLocales: ['en', 'ru', 'he'] }),
    ).toMatchObject({ locale: 'he_IL', alternateLocale: ['en_US', 'ru_RU'] })
  })
})

describe('markdown negotiation by URL language', () => {
  it('flag off: /ru is 404 like its HTML', async () => {
    setFlag(undefined)
    const { status } = await generateMarkdownForRoute('/ru', 'ru')
    expect(status).toBe(404)
  }, 30_000)

  it('flag on: /ru wins over the requested locale and is canonical to itself', async () => {
    setFlag('ru,he')
    const { status, markdown } = await generateMarkdownForRoute('/ru', 'he')
    expect(status).toBe(200)
    expect(markdown).toContain('- **Canonical URL:** https://erythro.ai/ru')
    expect(markdown).toContain('**Language versions:**')
    const ru = await generateMarkdownForRoute('/', 'ru')
    expect(ru.markdown).toContain('- **Canonical URL:** https://erythro.ai/\n')
    const notLive = await generateMarkdownForRoute('/ru/audit/report/1', 'ru')
    expect(notLive.status).toBe(404)
  }, 30_000)
})

describe('proxy Link header on the home versions', () => {
  it('sent on /, not on a non-live /ru', () => {
    setFlag(undefined)
    expect(proxy(new NextRequest('https://erythro.ai/')).headers.get('Link')).toBe(
      HOMEPAGE_LINK_HEADER,
    )
    expect(proxy(new NextRequest('https://erythro.ai/ru')).headers.get('Link')).toBeNull()
  })

  it('sent on the live /ru and /he', () => {
    setFlag('ru,he')
    for (const path of ['/ru', '/he']) {
      expect(proxy(new NextRequest(`https://erythro.ai${path}`)).headers.get('Link')).toBe(
        HOMEPAGE_LINK_HEADER,
      )
    }
    expect(proxy(new NextRequest('https://erythro.ai/ru/audit')).headers.get('Link')).toBeNull()
  })
})

describe('GA4 page_language', () => {
  const evalInline = () => new Function(`return ${PAGE_LANGUAGE_INLINE_EXPR}`)() as string

  it('URL prefix on the main site, locale lock on LP hosts', () => {
    expect(pageLanguageFor('/')).toBe('en')
    expect(pageLanguageFor('/audit')).toBe('en')
    expect(pageLanguageFor('/ru')).toBe('ru')
    expect(pageLanguageFor('/he/blog')).toBe('he')
    expect(pageLanguageFor('/russia')).toBe('en')
    expect(pageLanguageFor('/', 'ru')).toBe('ru')
    expect(pageLanguageFor('/he', 'xx')).toBe('he')
  })

  it('inline expression matches the TS helper', () => {
    for (const [path, lock] of [
      ['/', null],
      ['/audit', null],
      ['/ru', null],
      ['/he/', null],
      ['/he/blog/x', null],
      ['/russia', null],
      ['/', 'ru'],
      ['/lp/audit/leak/he', 'he'],
    ] as const) {
      window.history.replaceState(null, '', path)
      if (lock) document.documentElement.setAttribute('data-locale-lock', lock)
      else document.documentElement.removeAttribute('data-locale-lock')
      const expected = pageLanguageFor(path, lock)
      expect(evalInline()).toBe(expected)
      expect(readPageLanguageConfigParams()).toEqual({ page_language: expected })
    }
  })
})
