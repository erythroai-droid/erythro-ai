/**
 * Locale URL routing — Phase 6: audit hub (`/audit`) and checkout (`/order/…`) in RU/HE.
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 6».
 */
import { afterEach, describe, expect, it } from 'vitest'
import { withLocaleVersions } from '@/app/sitemap'
import { localePageMetadata } from '@/lib/localePageMetadata'
import {
  liveLocalesForPath,
  localeProxyDecision,
  localeSwitchTarget,
  routeHref,
} from '@/lib/localeRoutes'
import { generateMarkdownForRoute } from '@/lib/markdownNegotiation'
import { buildLlmsTxt } from '@/lib/llmsTxt'
import { mainSiteUrlWithLang } from '@/lib/auditLp'
import { needsEagerAdAnalytics } from '@/lib/analyticsEager'
import { getAllOrderSlugs, isNonSitemapOrderSlug } from '@/lib/orderPlans'

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
afterEach(() => setFlag(prevBaked))

/** A public plan from the static fallback (unit CI has no DB). */
const PUBLIC_SLUG = getAllOrderSlugs().find((slug) => !isNonSitemapOrderSlug(slug))!

describe('routing', () => {
  it('flag on: hub, checkout and payment return pages are live in RU/HE', () => {
    setFlag('ru,he')
    for (const path of ['/audit', `/order/${PUBLIC_SLUG}`, '/order/success', '/order/cancel']) {
      expect(liveLocalesForPath(path), path).toEqual(['en', 'ru', 'he'])
      expect(localeProxyDecision(`/ru${path}`), path).toEqual({ type: 'pass' })
      expect(localeProxyDecision(`/he${path}`), path).toEqual({ type: 'pass' })
    }
  })

  it('flag on: the private report status page stays EN-only (service path, ?lang=)', () => {
    setFlag('ru,he')
    expect(liveLocalesForPath('/audit/report/12')).toEqual(['en'])
    expect(localeProxyDecision('/ru/audit/report/12').type).toBe('not-found')
    expect(routeHref('he', '/audit/report/12?k=x')).toBe('/audit/report/12?k=x')
  })

  it('flag off: /ru/audit and /he/order/… still 404, EN unchanged', () => {
    setFlag(undefined)
    expect(liveLocalesForPath('/audit')).toEqual(['en'])
    expect(localeProxyDecision('/ru/audit').type).toBe('not-found')
    expect(localeProxyDecision(`/he/order/${PUBLIC_SLUG}`).type).toBe('not-found')
    expect(localeProxyDecision('/audit')).toEqual({ type: 'rewrite', pathname: '/en/audit' })
    expect(routeHref('ru', `/order/${PUBLIC_SLUG}`)).toBe(`/order/${PUBLIC_SLUG}`)
  })

  it('links and the language switcher stay in the URL language', () => {
    setFlag('ru,he')
    expect(routeHref('ru', '/audit')).toBe('/ru/audit')
    expect(routeHref('he', `/order/${PUBLIC_SLUG}`)).toBe(`/he/order/${PUBLIC_SLUG}`)
    expect(routeHref('ru', '/order/success')).toBe('/ru/order/success')
    expect(localeSwitchTarget('/audit', 'he')).toBe('/he/audit')
    expect(localeSwitchTarget(`/ru/order/${PUBLIC_SLUG}`, 'en')).toBe(`/order/${PUBLIC_SLUG}`)
  })
})

describe('metadata', () => {
  it('flag on: /he/audit is canonical to itself with the full hreflang set', () => {
    setFlag('ru,he')
    const meta = localePageMetadata({ path: '/audit', locale: 'he', title: 't', description: 'd' })
    expect(meta.alternates).toEqual({
      canonical: 'https://erythro.ai/he/audit',
      languages: {
        en: 'https://erythro.ai/audit',
        ru: 'https://erythro.ai/ru/audit',
        he: 'https://erythro.ai/he/audit',
        'x-default': 'https://erythro.ai/audit',
      },
    })
  })

  it('flag off: /audit and /order/… keep the relative canonical (as before Phase 6)', () => {
    setFlag(undefined)
    for (const path of ['/audit', `/order/${PUBLIC_SLUG}`]) {
      const meta = localePageMetadata({ path, locale: 'en', title: 't', description: 'd' })
      expect(meta.alternates).toEqual({ canonical: path })
      expect(meta.openGraph).toMatchObject({ url: `https://erythro.ai${path}` })
      expect(meta.openGraph).not.toHaveProperty('locale')
    }
  })
})

describe('ads LP → hub / home / legal links', () => {
  it('flag on: prefixed hub, home, privacy and terms instead of ?lang=', () => {
    setFlag('ru,he')
    expect(mainSiteUrlWithLang('/audit', 'ru')).toBe('https://erythro.ai/ru/audit')
    expect(mainSiteUrlWithLang('/audit', 'he')).toBe('https://erythro.ai/he/audit')
    expect(mainSiteUrlWithLang('/audit', 'en')).toBe('https://erythro.ai/audit?lang=en')
    expect(mainSiteUrlWithLang('/', 'ru')).toBe('https://erythro.ai/ru')
    expect(mainSiteUrlWithLang('/privacy', 'ru')).toBe('https://erythro.ai/ru/privacy')
    expect(mainSiteUrlWithLang('/terms', 'he')).toBe('https://erythro.ai/he/terms')
    expect(mainSiteUrlWithLang('/privacy', 'en')).toBe('https://erythro.ai/privacy?lang=en')
  })

  it('flag off / non-localized paths: EN URL with ?lang= (as before)', () => {
    setFlag(undefined)
    expect(mainSiteUrlWithLang('/audit', 'ru')).toBe('https://erythro.ai/audit?lang=ru')
    expect(mainSiteUrlWithLang('/privacy', 'he')).toBe('https://erythro.ai/privacy?lang=he')
    setFlag('ru,he')
    expect(mainSiteUrlWithLang('/audit/report/3?k=x', 'he')).toBe(
      'https://erythro.ai/audit/report/3?k=x&lang=he',
    )
    expect(mainSiteUrlWithLang('/audit', 'xx')).toBe('https://erythro.ai/audit')
  })
})

describe('payment return metadata helpers', () => {
  it('absoluteLocaleUrl points success/cancel at themselves, not the home', async () => {
    const { absoluteLocaleUrl } = await import('@/lib/localePath')
    expect(absoluteLocaleUrl('ru', '/order/success')).toBe('https://erythro.ai/ru/order/success')
    expect(absoluteLocaleUrl('he', '/order/cancel')).toBe('https://erythro.ai/he/order/cancel')
    expect(absoluteLocaleUrl('en', '/order/success')).toBe('https://erythro.ai/order/success')
  })
})

describe('eager ads analytics on conversion pages', () => {
  it('treats /ru|he/audit and /ru|he/order/… like their EN URLs', () => {
    for (const path of ['/ru/audit', '/he/audit', `/ru/order/${PUBLIC_SLUG}`, '/he/order/success']) {
      expect(needsEagerAdAnalytics(path, '', 'erythro.ai'), path).toBe(true)
    }
    expect(needsEagerAdAnalytics('/ru/portfolio', '', 'erythro.ai')).toBe(false)
  })
})

describe('sitemap', () => {
  it('flag on: hub and public plans get en/ru/he entries with the hreflang set', () => {
    setFlag('ru,he')
    const out = withLocaleVersions([{ path: '/audit' }, { path: `/order/${PUBLIC_SLUG}` }])
    expect(out.map((row) => row.url)).toEqual([
      'https://erythro.ai/audit',
      'https://erythro.ai/ru/audit',
      'https://erythro.ai/he/audit',
      `https://erythro.ai/order/${PUBLIC_SLUG}`,
      `https://erythro.ai/ru/order/${PUBLIC_SLUG}`,
      `https://erythro.ai/he/order/${PUBLIC_SLUG}`,
    ])
  })
})

describe('markdown negotiation', () => {
  it('flag on: /ru/audit and /he/order/… are canonical to themselves', async () => {
    setFlag('ru,he')
    const hub = await generateMarkdownForRoute('/ru/audit', 'en')
    expect(hub.status).toBe(200)
    expect(hub.markdown).toContain('- **Canonical URL:** https://erythro.ai/ru/audit')
    expect(hub.markdown).toContain('**Language versions:**')
    expect(hub.markdown).toContain('(https://erythro.ai/ru/contacts)')

    const plan = await generateMarkdownForRoute(`/he/order/${PUBLIC_SLUG}`, 'en')
    expect(plan.status).toBe(200)
    expect(plan.markdown).toContain(
      `- **Canonical URL:** https://erythro.ai/he/order/${PUBLIC_SLUG}`,
    )
    expect((await generateMarkdownForRoute('/ru/audit/report/1', 'ru')).status).toBe(404)
  }, 30_000)

  it('flag off: EN canonical, no language versions', async () => {
    setFlag(undefined)
    const hub = await generateMarkdownForRoute('/audit', 'ru')
    expect(hub.markdown).toContain('- **Canonical URL:** https://erythro.ai/audit')
    expect(hub.markdown).not.toContain('Language versions')
    expect((await generateMarkdownForRoute('/ru/audit', 'ru')).status).toBe(404)
  }, 30_000)
})

describe('llms.txt', () => {
  it('lists the audit hub next to each language home', () => {
    setFlag('ru,he')
    const body = buildLlmsTxt()
    expect(body).toContain('[AI-аудит сайта](https://erythro.ai/ru/audit)')
    expect(body).toContain('[ביקורת אתר AI](https://erythro.ai/he/audit)')
    expect(body).toContain('[AI website audit](https://erythro.ai/audit)')
  })
})
