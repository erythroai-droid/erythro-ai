import { afterEach, describe, expect, it } from 'vitest'
import {
  LOCALE_NOT_FOUND_PATH,
  LOCALE_ROUTES_ENV,
  LOCALE_ROUTES_PUBLIC_ENV,
  enabledLocaleRoutes,
  hasLocaleRoute,
  isLocaleRouteEnabled,
  isLocaleRoutedPath,
  isLocalizedSection,
  localeProxyDecision,
  localeRevalidationPaths,
  localeSwitchTarget,
  parseLocaleRoutes,
  routableLocales,
  routeHref,
  routeHrefForPathname,
} from '@/lib/localeRoutes'

const off = {}
const heOnly = { [LOCALE_ROUTES_ENV]: 'he' }
const both = { [LOCALE_ROUTES_ENV]: 'ru,he' }

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
afterEach(() => {
  if (prevBaked === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = prevBaked
})

describe('parseLocaleRoutes', () => {
  it('is off by default', () => {
    for (const raw of [undefined, null, '', '   ', 'off', '0', 'false']) {
      expect(parseLocaleRoutes(raw)).toEqual([])
    }
  })

  it('keeps known prefixed locales only, deduped, in stable order', () => {
    expect(parseLocaleRoutes('ru,he')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes('he,ru')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes(' HE , ru ,ru')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes('ru he')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes('en,fr,de')).toEqual([])
  })
})

describe('flag helpers', () => {
  it('read LOCALE_ROUTES (or its public mirror) from an explicit env', () => {
    expect(enabledLocaleRoutes(off)).toEqual([])
    expect(enabledLocaleRoutes(heOnly)).toEqual(['he'])
    expect(enabledLocaleRoutes({ [LOCALE_ROUTES_PUBLIC_ENV]: 'ru' })).toEqual(['ru'])
    expect(isLocaleRouteEnabled('en', off)).toBe(true)
    expect(isLocaleRouteEnabled('ru', off)).toBe(false)
    expect(isLocaleRouteEnabled('he', heOnly)).toBe(true)
    expect(isLocaleRouteEnabled('ru', heOnly)).toBe(false)
    expect(isLocaleRouteEnabled('fr', both)).toBe(false)
    expect(routableLocales(off)).toEqual(['en'])
    expect(routableLocales(both)).toEqual(['en', 'ru', 'he'])
  })

  it('defaults to the build-time NEXT_PUBLIC_LOCALE_ROUTES (off when unset)', () => {
    delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
    expect(enabledLocaleRoutes()).toEqual([])
    expect(routableLocales()).toEqual(['en'])
    process.env.NEXT_PUBLIC_LOCALE_ROUTES = 'he'
    expect(enabledLocaleRoutes()).toEqual(['he'])
    expect(isLocaleRouteEnabled('he')).toBe(true)
  })
})

describe('section readiness (Phase 1: home, 3: static pages, 4: services / portfolio, 5: blog)', () => {
  it('home, static pages, services, portfolio and blog are ready; other sections are not', () => {
    expect(isLocalizedSection('/')).toBe(true)
    expect(isLocalizedSection('/ru')).toBe(true)
    expect(isLocalizedSection('/#cases')).toBe(true)
    expect(isLocalizedSection('/?utm_source=x')).toBe(true)
    for (const path of [
      '/about',
      '/contacts',
      '/privacy',
      '/terms',
      '/accessibility',
      '/he/privacy',
      '/services/development',
      '/portfolio',
      '/portfolio/ember',
      '/ru/portfolio/ember',
      '/blog',
      '/blog/page/2',
      '/he/blog/x',
    ]) {
      expect(isLocalizedSection(path)).toBe(true)
    }
    expect(isLocalizedSection('/audit')).toBe(true)
    expect(isLocalizedSection('/ru/order/audit-pro')).toBe(true)
    expect(isLocalizedSection('/order/success')).toBe(true)
    expect(isLocalizedSection('/he/audit/report/1')).toBe(false)
    expect(isLocalizedSection('/audit/report/1')).toBe(false)
    expect(isLocalizedSection('/unsubscribe')).toBe(false)
    expect(isLocalizedSection('/blogger')).toBe(false)
    expect(isLocalizedSection('/abouts')).toBe(false)
    expect(isLocalizedSection('/portfolios')).toBe(false)
  })

  it('matches custom sections on whole segments', () => {
    const sections = ['/', '/blog']
    expect(isLocalizedSection('/blog', sections)).toBe(true)
    expect(isLocalizedSection('/blog/page/2', sections)).toBe(true)
    expect(isLocalizedSection('/blogger', sections)).toBe(false)
  })

  it('hasLocaleRoute needs both the flag and a ready section', () => {
    expect(hasLocaleRoute('en', '/audit', off)).toBe(true)
    expect(hasLocaleRoute('ru', '/', off)).toBe(false)
    expect(hasLocaleRoute('ru', '/', both)).toBe(true)
    expect(hasLocaleRoute('ru', '/audit', both)).toBe(true)
    expect(hasLocaleRoute('ru', '/audit/report/1', both)).toBe(false)
    expect(hasLocaleRoute('ru', '/', heOnly)).toBe(false)
  })
})

describe('routeHref (links never point at a 404)', () => {
  it('flag off: every link stays EN', () => {
    expect(routeHref('ru', '/', off)).toBe('/')
    expect(routeHref('he', '/#cases', off)).toBe('/#cases')
    expect(routeHref('ru', '/audit', off)).toBe('/audit')
  })

  it('flag on: links keep the prefix, service paths stay EN', () => {
    expect(routeHref('ru', '/', both)).toBe('/ru')
    expect(routeHref('he', '/#cases', both)).toBe('/he#cases')
    expect(routeHref('he', '/audit', both)).toBe('/he/audit')
    expect(routeHref('ru', '/order/audit-pro?lang=ru', both)).toBe('/ru/order/audit-pro?lang=ru')
    expect(routeHref('ru', '/audit/report/1?k=x', both)).toBe('/audit/report/1?k=x')
    expect(routeHref('he', '/he/audit', both)).toBe('/he/audit')
    expect(routeHref('en', '/he/audit', both)).toBe('/audit')
    expect(routeHref('ru', '/', heOnly)).toBe('/')
    expect(routeHref('en', '/', both)).toBe('/')
  })

  it('passes non-site hrefs through', () => {
    expect(routeHref('ru', '#faq', both)).toBe('#faq')
    expect(routeHref('ru', 'https://ai-audit-ru.erythro.ai/', both)).toBe(
      'https://ai-audit-ru.erythro.ai/',
    )
    expect(routeHref('ru', '/api/contact', both)).toBe('/api/contact')
  })

  it('routeHrefForPathname uses the URL locale (public or rewritten EN path)', () => {
    expect(routeHrefForPathname('/ru', '/#cases', both)).toBe('/ru#cases')
    expect(routeHrefForPathname('/', '/#cases', both)).toBe('/#cases')
    expect(routeHrefForPathname('/en/audit', '/', both)).toBe('/')
    expect(routeHrefForPathname('/audit', '/', both)).toBe('/')
  })
})

describe('localeSwitchTarget (language switcher)', () => {
  it('flag off: never navigates (switch in place, as before)', () => {
    expect(localeSwitchTarget('/', 'ru', off)).toBeNull()
    expect(localeSwitchTarget('/', 'he', off)).toBeNull()
    expect(localeSwitchTarget('/audit', 'ru', off)).toBeNull()
  })

  it('flag on: moves between /, /ru, /he on the home page', () => {
    expect(localeSwitchTarget('/', 'ru', both)).toBe('/ru')
    expect(localeSwitchTarget('/', 'he', both)).toBe('/he')
    expect(localeSwitchTarget('/ru', 'he', both)).toBe('/he')
    expect(localeSwitchTarget('/he', 'en', both)).toBe('/')
    expect(localeSwitchTarget('/ru', 'ru', both)).toBeNull()
    expect(localeSwitchTarget('/', 'en', both)).toBeNull()
  })

  it('locale without live URL → EN URL (cookie carries the language)', () => {
    expect(localeSwitchTarget('/he', 'ru', heOnly)).toBe('/')
    expect(localeSwitchTarget('/', 'ru', heOnly)).toBeNull()
  })

  it('audit and checkout move between language versions; service paths switch in place', () => {
    expect(localeSwitchTarget('/audit', 'ru', both)).toBe('/ru/audit')
    expect(localeSwitchTarget('/order/audit-pro', 'he', both)).toBe('/he/order/audit-pro')
    expect(localeSwitchTarget('/audit/report/1', 'ru', both)).toBeNull()
  })
})

describe('isLocaleRoutedPath', () => {
  it('routes marketing paths through [locale]', () => {
    for (const p of ['/', '/audit', '/blog', '/blog/x', '/ru', '/he/audit', '/en/blog', '/unknown']) {
      expect(isLocaleRoutedPath(p), p).toBe(true)
    }
  })

  it('leaves non-frontend paths alone', () => {
    for (const p of [
      '/api',
      '/api/contact',
      '/admin',
      '/admin/collections/users',
      '/lp/audit/leak/he',
      '/_next/data/x',
      '/_vercel/insights/view',
      '/__nextjs_original-stack-frame',
      '/.well-known/security.txt',
      '/my-route',
      '/openapi.json',
      '/robots.txt',
      '/sitemap.xml',
      '/llms.txt',
      '/blog/rss.xml',
    ]) {
      expect(isLocaleRoutedPath(p), p).toBe(false)
    }
  })
})

describe('localeProxyDecision', () => {
  it('rewrites EN URLs to the internal /en tree', () => {
    expect(localeProxyDecision('/', off)).toEqual({ type: 'rewrite', pathname: '/en' })
    expect(localeProxyDecision('/audit', off)).toEqual({ type: 'rewrite', pathname: '/en/audit' })
    expect(localeProxyDecision('/blog/page/2', off)).toEqual({
      type: 'rewrite',
      pathname: '/en/blog/page/2',
    })
    expect(localeProxyDecision('/unknown/x', off)).toEqual({
      type: 'rewrite',
      pathname: '/en/unknown/x',
    })
  })

  it('308s /en and /en/… to the unprefixed URL', () => {
    expect(localeProxyDecision('/en', off)).toEqual({ type: 'redirect', pathname: '/' })
    expect(localeProxyDecision('/en/audit', both)).toEqual({ type: 'redirect', pathname: '/audit' })
  })

  it('flag off: /ru and /he stay 404', () => {
    for (const p of ['/ru', '/he', '/ru/audit', '/he/blog/x']) {
      expect(localeProxyDecision(p, off), p).toEqual({
        type: 'not-found',
        pathname: LOCALE_NOT_FOUND_PATH,
      })
    }
  })

  it('flag on: live locale URLs pass, service paths 404', () => {
    expect(localeProxyDecision('/ru', both)).toEqual({ type: 'pass' })
    expect(localeProxyDecision('/he', both)).toEqual({ type: 'pass' })
    expect(localeProxyDecision('/ru/audit', both)).toEqual({ type: 'pass' })
    expect(localeProxyDecision('/he/order/audit-pro', both)).toEqual({ type: 'pass' })
    expect(localeProxyDecision('/ru/audit/report/1', both).type).toBe('not-found')
    expect(localeProxyDecision('/he/unsubscribe', both).type).toBe('not-found')
    expect(localeProxyDecision('/ru', heOnly).type).toBe('not-found')
    expect(localeProxyDecision('/he/api/contact', both).type).toBe('not-found')
  })

  it('never touches service paths', () => {
    for (const p of ['/api/contact', '/admin', '/lp/audit/leak/ru', '/robots.txt', '/sitemap.xml']) {
      expect(localeProxyDecision(p, both), p).toEqual({ type: 'pass' })
    }
  })
})

describe('localeRevalidationPaths', () => {
  it('expands public paths to every rendered locale variant', () => {
    expect(localeRevalidationPaths('/audit')).toEqual([
      '/audit',
      '/en/audit',
      '/ru/audit',
      '/he/audit',
    ])
    expect(localeRevalidationPaths('/')).toEqual(['/', '/en', '/ru', '/he'])
    expect(localeRevalidationPaths('/ru/blog?x=1')).toEqual(['/ru/blog', '/en/blog', '/he/blog'])
  })

  it('keeps non-frontend paths as-is', () => {
    expect(localeRevalidationPaths('/sitemap.xml')).toEqual(['/sitemap.xml'])
    expect(localeRevalidationPaths('/blog/rss.xml')).toEqual(['/blog/rss.xml'])
  })
})
