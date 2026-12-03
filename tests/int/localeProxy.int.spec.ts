import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import {
  LOCALE_NOT_FOUND_PATH,
  NON_LOCALE_PATHS,
  NON_LOCALE_ROOT_SEGMENTS,
  isLocaleRoutedPath,
} from '@/lib/localeRoutes'

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
afterEach(() => setFlag(prevBaked))

function run(url: string, accept = 'text/html') {
  const res = proxy(new NextRequest(url, { headers: { accept } }))
  const rewrite = res.headers.get('x-middleware-rewrite')
  return {
    status: res.status,
    location: res.headers.get('location'),
    rewritePath: rewrite ? new URL(rewrite).pathname : null,
    rewriteSearch: rewrite ? new URL(rewrite).search : null,
    robots: res.headers.get('x-robots-tag'),
    link: res.headers.get('link'),
  }
}

describe('proxy locale routing — flag off (production today)', () => {
  it('serves EN URLs from the internal /en tree without changing the address', () => {
    setFlag(undefined)
    expect(run('https://erythro.ai/').rewritePath).toBe('/en')
    expect(run('https://erythro.ai/audit').rewritePath).toBe('/en/audit')
    expect(run('https://erythro.ai/services/development').rewritePath).toBe(
      '/en/services/development',
    )
    expect(run('https://erythro.ai/blog/page/2').rewritePath).toBe('/en/blog/page/2')
    const withQuery = run('https://erythro.ai/portfolio?utm_source=x')
    expect(withQuery.rewritePath).toBe('/en/portfolio')
    expect(withQuery.rewriteSearch).toBe('?utm_source=x')
    // Unknown paths still reach the catch-all 404 (now /en/[...slug]).
    expect(run('https://erythro.ai/does-not-exist').rewritePath).toBe('/en/does-not-exist')
  })

  it('keeps the homepage discovery Link header on the rewritten response', () => {
    setFlag(undefined)
    const home = run('https://erythro.ai/')
    expect(home.link).toBeTruthy()
    expect(home.rewritePath).toBe('/en')
  })

  it('/ru and /he keep returning 404', () => {
    setFlag(undefined)
    for (const p of ['/ru', '/he', '/ru/audit', '/he/blog']) {
      const r = run(`https://erythro.ai${p}`)
      expect(r.rewritePath, p).toBe(LOCALE_NOT_FOUND_PATH)
      expect(r.location, p).toBeNull()
    }
  })

  it('308s /en/… to the unprefixed URL with the query kept', () => {
    setFlag(undefined)
    const r = run('https://erythro.ai/en/audit?gclid=1')
    expect(r.status).toBe(308)
    expect(r.location).toBe('https://erythro.ai/audit?gclid=1')
    expect(run('https://erythro.ai/en').location).toBe('https://erythro.ai/')
  })

  it('does not touch service routes', () => {
    setFlag(undefined)
    for (const p of [
      '/api/contact',
      '/api/blog/x',
      '/admin',
      '/admin/collections/users',
      '/lp/audit/leak/ru',
      '/robots.txt',
      '/sitemap.xml',
      '/my-route',
      '/.well-known/acp',
    ]) {
      const r = run(`https://erythro.ai${p}`)
      expect(r.rewritePath, p).toBeNull()
      expect(r.location, p).toBeNull()
    }
  })

  it('keeps the ads redirect /audit?utm_campaign=… → ai-audit LP', () => {
    setFlag(undefined)
    const r = run('https://erythro.ai/audit?utm_campaign=search_ru&gclid=9')
    expect(r.status).toBe(307)
    expect(r.location).toBe('https://ai-audit-ru.erythro.ai/?utm_campaign=search_ru&gclid=9')
  })

  it('keeps markdown negotiation on EN URLs', () => {
    setFlag(undefined)
    const r = run('https://erythro.ai/audit', 'text/markdown')
    expect(r.rewritePath).toBe('/api/markdown-negotiate')
  })

  it('301s the retired leak-* calculator to ai-audit-* with the query; API stays', () => {
    setFlag(undefined)
    const root = run('https://leak-ru.erythro.ai/?utm_campaign=calc_ru&gclid=7')
    expect(root.status).toBe(301)
    expect(root.location).toBe('https://ai-audit-ru.erythro.ai/?utm_campaign=calc_ru&gclid=7')
    expect(root.robots).toBe('noindex, nofollow')
    const report = run('https://leak-he.erythro.ai/?report=42&k=abc&rev=50000&clients=120')
    expect(report.status).toBe(301)
    expect(report.location).toBe(
      'https://ai-audit-he.erythro.ai/?report=42&k=abc&rev=50000&clients=120',
    )
    const deep = run('https://leak-en.erythro.ai/privacy')
    expect(deep.status).toBe(301)
    expect(deep.location).toBe('https://ai-audit-en.erythro.ai/')
    const api = run('https://leak-en.erythro.ai/api/contact')
    expect(api.status).toBe(200)
    expect(api.location).toBeNull()
    expect(api.robots).toBe('noindex, nofollow')
    // Old asset paths have no page behind them any more.
    expect(run('https://leak-en.erythro.ai/_next/static/x.js').status).toBe(301)
    // Other LP hosts keep their own routing.
    expect(run('https://audit-pro-ru.erythro.ai/').rewritePath).toBe('/lp/audit/pro/ru')
  })

  it('301s the retired audit-* free LP (and the audit-rus alias) to ai-audit-* with the query', () => {
    setFlag(undefined)
    const ads = run('https://audit-he.erythro.ai/?utm_source=google&utm_campaign=search_he&gclid=5')
    expect(ads.status).toBe(301)
    expect(ads.location).toBe(
      'https://ai-audit-he.erythro.ai/?utm_source=google&utm_campaign=search_he&gclid=5',
    )
    expect(ads.robots).toBe('noindex, nofollow')
    expect(run('https://audit-en.erythro.ai/terms').location).toBe('https://ai-audit-en.erythro.ai/')
    expect(run('https://audit-rus.erythro.ai/').location).toBe('https://ai-audit-ru.erythro.ai/')
    expect(run('https://audit-ru.erythro.ai/api/contact').status).toBe(200)
    expect(run('https://audit-diag-he.erythro.ai/').rewritePath).toBe('/lp/audit/diagnostic/he')
  })

  it('leaves LP hosts untouched', () => {
    setFlag(undefined)
    expect(run('https://ai-audit-he.erythro.ai/').rewritePath).toBe('/lp/audit/leak/he')
    const legal = run('https://ai-audit-ru.erythro.ai/privacy')
    expect(legal.status).toBe(308)
    expect(legal.location).toBe('https://erythro.ai/privacy')
  })
})

describe('proxy locale routing — flag on (LOCALE_ROUTES=ru,he)', () => {
  it('passes the RU/HE home pages through unchanged', () => {
    setFlag('ru,he')
    for (const p of ['/ru', '/he']) {
      const r = run(`https://erythro.ai${p}`)
      expect(r.rewritePath, p).toBeNull()
      expect(r.location, p).toBeNull()
      expect(r.status, p).toBe(200)
    }
  })

  it('404s RU/HE service paths that have no language versions', () => {
    setFlag('ru,he')
    // Phase 6: the audit hub and checkout are live, the private report status page is not
    expect(run('https://erythro.ai/ru/audit').rewritePath).toBeNull()
    expect(run('https://erythro.ai/ru/audit/report/1').rewritePath).toBe(LOCALE_NOT_FOUND_PATH)
    expect(run('https://erythro.ai/he/order/audit-pro').rewritePath).toBeNull()
    // Phase 5: the blog and its RU/HE RSS feeds are live
    expect(run('https://erythro.ai/he/blog/x').rewritePath).toBeNull()
    expect(run('https://erythro.ai/ru/blog/rss.xml').rewritePath).toBeNull()
  })

  it('honours a partial flag', () => {
    setFlag('he')
    expect(run('https://erythro.ai/he').rewritePath).toBeNull()
    expect(run('https://erythro.ai/ru').rewritePath).toBe(LOCALE_NOT_FOUND_PATH)
  })

  it('EN behaviour does not depend on the flag', () => {
    setFlag('ru,he')
    expect(run('https://erythro.ai/').rewritePath).toBe('/en')
    expect(run('https://erythro.ai/audit').rewritePath).toBe('/en/audit')
    expect(run('https://erythro.ai/en/audit').location).toBe('https://erythro.ai/audit')
  })
})

/**
 * Inventory: every route outside `(frontend)/[locale]` must be excluded from the `/en` rewrite,
 * and every `[locale]` section must be routed. Catches a new top-level route that would
 * otherwise silently start 404-ing behind the rewrite.
 */
describe('route inventory vs proxy exclusions', () => {
  const appDir = path.resolve(__dirname, '../../src/app')
  const entries = (dir: string) => fs.readdirSync(dir, { withFileTypes: true })
  const isGroup = (name: string) => name.startsWith('(') && name.endsWith(')')
  const routeSegment = (name: string) => (name === 'sitemap.ts' ? 'sitemap.xml' : name)

  it('top-level non-frontend routes are never rewritten', () => {
    const segments: string[] = []
    for (const e of entries(appDir)) {
      if (e.name === '(frontend)') continue
      if (isGroup(e.name)) {
        for (const child of entries(path.join(appDir, e.name))) {
          if (child.isDirectory()) segments.push(child.name)
        }
      } else if (e.isDirectory() || e.name === 'sitemap.ts') {
        segments.push(routeSegment(e.name))
      }
    }
    expect(segments.length).toBeGreaterThan(5)
    for (const seg of segments) {
      expect(isLocaleRoutedPath(`/${seg}`), `/${seg} must be excluded`).toBe(false)
      expect(isLocaleRoutedPath(`/${seg}/x`), `/${seg}/x must be excluded`).toBe(false)
    }
  })

  it('(frontend) has nothing outside [locale] except the listed file routes', () => {
    const frontend = path.join(appDir, '(frontend)')
    const outside: string[] = []
    const walk = (dir: string, rel: string) => {
      for (const e of entries(dir)) {
        if (rel === '' && e.name === '[locale]') continue
        const next = `${rel}/${e.name}`
        if (e.isDirectory()) walk(path.join(dir, e.name), next)
        else outside.push(next)
      }
    }
    walk(frontend, '')
    expect(outside.sort()).toEqual(NON_LOCALE_PATHS.map((p) => `${p}/route.ts`).sort())
  })

  it('every [locale] section is routed and does not collide with exclusions', () => {
    const localeDir = path.join(appDir, '(frontend)', '[locale]')
    const sections = entries(localeDir)
      .filter((e) => e.isDirectory() && !e.name.startsWith('['))
      .map((e) => e.name)
    expect(sections).toContain('audit')
    expect(sections).toContain('blog')
    for (const s of sections) {
      expect((NON_LOCALE_ROOT_SEGMENTS as readonly string[]).includes(s), s).toBe(false)
      expect(isLocaleRoutedPath(`/${s}`), s).toBe(true)
    }
  })
})
