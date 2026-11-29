import { describe, expect, it } from 'vitest'
import {
  absoluteLocaleUrl,
  buildLocaleAlternates,
  isLocalizablePath,
  localePath,
  parsePathLocale,
  pathLocalePrefix,
  stripLocalePrefix,
} from '@/lib/localePath'

const ORIGIN = 'https://erythro.ai'

describe('pathLocalePrefix / parsePathLocale', () => {
  it('detects locale prefixes on whole segments only', () => {
    expect(pathLocalePrefix('/ru')).toBe('ru')
    expect(pathLocalePrefix('/ru/')).toBe('ru')
    expect(pathLocalePrefix('/he/audit')).toBe('he')
    expect(pathLocalePrefix('/en/blog/x')).toBe('en')
    expect(pathLocalePrefix('/')).toBeNull()
    expect(pathLocalePrefix('/audit')).toBeNull()
    expect(pathLocalePrefix('/russia')).toBeNull()
    expect(pathLocalePrefix('/hebrew/x')).toBeNull()
    expect(pathLocalePrefix('/RU/audit')).toBeNull()
  })

  it('parses effective locale, prefix and the bare path', () => {
    expect(parsePathLocale('/')).toEqual({ locale: 'en', prefix: null, path: '/' })
    expect(parsePathLocale('/audit')).toEqual({ locale: 'en', prefix: null, path: '/audit' })
    expect(parsePathLocale('/ru')).toEqual({ locale: 'ru', prefix: 'ru', path: '/' })
    expect(parsePathLocale('/ru/')).toEqual({ locale: 'ru', prefix: 'ru', path: '/' })
    expect(parsePathLocale('/he/services/development')).toEqual({
      locale: 'he',
      prefix: 'he',
      path: '/services/development',
    })
    // Proxy-rewritten EN path and legacy /en/ links.
    expect(parsePathLocale('/en/audit')).toEqual({ locale: 'en', prefix: 'en', path: '/audit' })
    expect(parsePathLocale('/en')).toEqual({ locale: 'en', prefix: 'en', path: '/' })
  })

  it('normalizes trailing slashes and empty input', () => {
    expect(parsePathLocale('').path).toBe('/')
    expect(parsePathLocale('/audit/').path).toBe('/audit')
    expect(parsePathLocale('/ru/blog/page/2/').path).toBe('/blog/page/2')
  })
})

describe('stripLocalePrefix', () => {
  it('removes ru/he/en prefixes and keeps everything else', () => {
    expect(stripLocalePrefix('/ru/audit')).toBe('/audit')
    expect(stripLocalePrefix('/he')).toBe('/')
    expect(stripLocalePrefix('/en/blog')).toBe('/blog')
    expect(stripLocalePrefix('/russia')).toBe('/russia')
    expect(stripLocalePrefix('/portfolio/ember')).toBe('/portfolio/ember')
    expect(stripLocalePrefix('/')).toBe('/')
  })
})

describe('localePath', () => {
  it('matches the plan contract (§3.5)', () => {
    expect(localePath('en', '/audit')).toBe('/audit')
    expect(localePath('ru', '/audit')).toBe('/ru/audit')
    expect(localePath('he', '/')).toBe('/he')
    expect(localePath('en', '/')).toBe('/')
  })

  it('handles nested paths and never emits /en', () => {
    expect(localePath('he', '/services/development')).toBe('/he/services/development')
    expect(localePath('ru', '/blog/page/2')).toBe('/ru/blog/page/2')
    expect(localePath('en', '/en/blog')).toBe('/blog')
    expect(localePath('en', '/ru/audit')).toBe('/audit')
    expect(localePath('he', '/ru/audit')).toBe('/he/audit')
    expect(localePath('ru', '/ru/audit')).toBe('/ru/audit')
  })

  it('drops trailing slashes (site has trailingSlash: false)', () => {
    expect(localePath('ru', '/audit/')).toBe('/ru/audit')
    expect(localePath('ru', '/ru/')).toBe('/ru')
    expect(localePath('en', '/audit/')).toBe('/audit')
  })

  it('keeps query and hash', () => {
    expect(localePath('ru', '/audit?tab=prices#faq')).toBe('/ru/audit?tab=prices#faq')
    expect(localePath('ru', '/#cases')).toBe('/ru#cases')
    expect(localePath('he', '/?utm_source=x')).toBe('/he?utm_source=x')
    expect(localePath('en', '/he/blog?page=2#top')).toBe('/blog?page=2#top')
  })

  it('leaves non-site and service links untouched', () => {
    expect(localePath('ru', 'https://ai-audit-ru.erythro.ai/')).toBe('https://ai-audit-ru.erythro.ai/')
    expect(localePath('ru', '//evil.example/x')).toBe('//evil.example/x')
    expect(localePath('ru', 'mailto:hi@example.com')).toBe('mailto:hi@example.com')
    expect(localePath('ru', '#faq')).toBe('#faq')
    expect(localePath('ru', 'audit')).toBe('audit')
    expect(localePath('ru', '')).toBe('')
    expect(localePath('ru', '/api/contact')).toBe('/api/contact')
    expect(localePath('he', '/admin')).toBe('/admin')
    expect(localePath('he', '/lp/audit/leak/he')).toBe('/lp/audit/leak/he')
    expect(localePath('ru', '/audit/report/123?lang=ru')).toBe('/audit/report/123?lang=ru')
    expect(localePath('ru', '/unsubscribe?t=abc')).toBe('/unsubscribe?t=abc')
    expect(localePath('ru', '/llms.txt')).toBe('/llms.txt')
    expect(localePath('ru', '/images/og/x.png')).toBe('/images/og/x.png')
    expect(localePath('ru', '/.well-known/security.txt')).toBe('/.well-known/security.txt')
  })
})

describe('isLocalizablePath', () => {
  it('accepts marketing paths and rejects service ones', () => {
    expect(isLocalizablePath('/')).toBe(true)
    expect(isLocalizablePath('/audit')).toBe(true)
    expect(isLocalizablePath('/audit?x=1')).toBe(true)
    expect(isLocalizablePath('/order/audit-pro')).toBe(true)
    expect(isLocalizablePath('/apiary')).toBe(true)
    expect(isLocalizablePath('/api')).toBe(false)
    expect(isLocalizablePath('/api/blog')).toBe(false)
    expect(isLocalizablePath('/ru/api/blog')).toBe(false)
    expect(isLocalizablePath('/audit/report/5')).toBe(false)
    expect(isLocalizablePath('/sitemap.xml')).toBe(false)
    expect(isLocalizablePath('https://erythro.ai/audit')).toBe(false)
  })
})

describe('absoluteLocaleUrl', () => {
  it('builds canonical absolute URLs without a trailing slash on the home page', () => {
    expect(absoluteLocaleUrl('en', '/', ORIGIN)).toBe('https://erythro.ai')
    expect(absoluteLocaleUrl('ru', '/', ORIGIN)).toBe('https://erythro.ai/ru')
    expect(absoluteLocaleUrl('he', '/audit', ORIGIN)).toBe('https://erythro.ai/he/audit')
    expect(absoluteLocaleUrl('en', '/ru/audit', `${ORIGIN}/`)).toBe('https://erythro.ai/audit')
  })
})

describe('buildLocaleAlternates', () => {
  it('lists every available version plus x-default = EN', () => {
    expect(buildLocaleAlternates('/audit', ['en', 'ru', 'he'], { origin: ORIGIN })).toEqual({
      canonical: 'https://erythro.ai/audit',
      languages: {
        en: 'https://erythro.ai/audit',
        ru: 'https://erythro.ai/ru/audit',
        he: 'https://erythro.ai/he/audit',
        'x-default': 'https://erythro.ai/audit',
      },
    })
  })

  it('is self-canonical for the current locale and accepts a prefixed input path', () => {
    const alt = buildLocaleAlternates('/he', ['en', 'ru', 'he'], {
      origin: ORIGIN,
      currentLocale: 'he',
    })
    expect(alt.canonical).toBe('https://erythro.ai/he')
    expect(alt.languages.en).toBe('https://erythro.ai')
    expect(alt.languages.ru).toBe('https://erythro.ai/ru')
  })

  it('omits missing translations (§3.7) and x-default without EN', () => {
    expect(
      buildLocaleAlternates('/blog/post', ['en', 'ru'], { origin: ORIGIN }).languages,
    ).toEqual({
      en: 'https://erythro.ai/blog/post',
      ru: 'https://erythro.ai/ru/blog/post',
      'x-default': 'https://erythro.ai/blog/post',
    })
    expect(
      buildLocaleAlternates('/blog/post', ['he'], { origin: ORIGIN, currentLocale: 'he' }),
    ).toEqual({
      canonical: 'https://erythro.ai/he/blog/post',
      languages: { he: 'https://erythro.ai/he/blog/post' },
    })
  })

  it('defaults to the canonical site origin', () => {
    const alt = buildLocaleAlternates('/', ['en'])
    expect(alt.canonical).toMatch(/^https?:\/\/[^/]+$/)
  })
})
