/**
 * Locale routing (Phase 1): client code that looks at the pathname must give the same answer
 * for the public URL (`/audit`), the proxy-rewritten SSR path (`/en/audit`) and the RU/HE homes
 * (`/ru`, `/he`). A mismatch between SSR and hydration orphans the splash plate (PIT-126).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MOBILE_QUICK_SPLASH_MQ,
  SPLASH_SKIP_BOOTSTRAP_SCRIPT,
  SPLASH_SKIP_HTML_ATTR,
  resolveSplashNavigation,
  shouldSkipSplashSurface,
} from '@/lib/splash'
import { LOCALE_BOOTSTRAP_SCRIPT, LOCALE_COOKIE, LOCALE_STORAGE_KEY } from '@/lib/sitePrefs'

function mockMatchMedia(mobile: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((query: string) => ({
      matches: mobile ? query === MOBILE_QUICK_SPLASH_MQ : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

function clearCookies() {
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; path=/; max-age=0`
  }
}

function runInline(script: string) {
  // Same as the browser running the inline <script> from layout.tsx.
  new Function(script)()
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  clearCookies()
  document.documentElement.removeAttribute(SPLASH_SKIP_HTML_ATTR)
  document.documentElement.removeAttribute('data-locale-lock')
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
  delete (window as { __erythroSplashDone?: boolean }).__erythroSplashDone
  mockMatchMedia(false)
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
})

describe('shouldSkipSplashSurface ignores the locale prefix / EN rewrite', () => {
  it('conversion pages skip whether SSR sees /en/audit or the client sees /audit', () => {
    for (const p of ['/audit', '/en/audit', '/ru/audit', '/order/x', '/en/order/x']) {
      expect(shouldSkipSplashSurface(p, '', 'erythro.ai'), p).toBe(true)
    }
  })

  it('home and organic inner pages keep the splash on both sides', () => {
    for (const p of ['/', '/en', '/ru', '/he', '/portfolio', '/en/portfolio']) {
      expect(shouldSkipSplashSurface(p, '', 'erythro.ai'), p).toBe(false)
    }
  })

  it('SSR (/en/…) and client (/…) always agree', () => {
    for (const p of ['/', '/audit', '/audit/report/1', '/order/a', '/blog/x', '/services/development']) {
      const ssr = p === '/' ? '/en' : `/en${p}`
      expect(shouldSkipSplashSurface(ssr, '', 'erythro.ai'), p).toBe(
        shouldSkipSplashSurface(p, '', 'erythro.ai'),
      )
    }
  })
})

describe('resolveSplashNavigation treats /ru and /he as the home page', () => {
  it('restores mid-page scroll on RU/HE home like on /', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    for (const p of ['/', '/ru', '/he', '/en']) {
      sessionStorage.setItem('erythro:home-scroll', '900')
      expect(resolveSplashNavigation(p), p).toEqual({ mode: 'quick', scrollY: 900 })
    }
    sessionStorage.setItem('erythro:home-scroll', '900')
    expect(resolveSplashNavigation('/ru/audit')).toEqual({ mode: 'quick', scrollY: 0 })
  })
})

describe('SPLASH_SKIP_BOOTSTRAP_SCRIPT (inline, before paint)', () => {
  it('is valid JavaScript', () => {
    expect(() => new Function(SPLASH_SKIP_BOOTSTRAP_SCRIPT)).not.toThrow()
  })

  it('treats /ru and /he as home on mobile (keeps the home splash)', () => {
    mockMatchMedia(true)
    for (const p of ['/ru', '/he']) {
      document.documentElement.removeAttribute(SPLASH_SKIP_HTML_ATTR)
      window.history.replaceState({}, '', p)
      runInline(SPLASH_SKIP_BOOTSTRAP_SCRIPT)
      expect(document.documentElement.hasAttribute(SPLASH_SKIP_HTML_ATTR), p).toBe(false)
    }
  })

  it('still skips on mobile inner pages and conversion pages', () => {
    mockMatchMedia(true)
    window.history.replaceState({}, '', '/portfolio')
    runInline(SPLASH_SKIP_BOOTSTRAP_SCRIPT)
    expect(document.documentElement.getAttribute(SPLASH_SKIP_HTML_ATTR)).toBe('1')

    mockMatchMedia(false)
    document.documentElement.removeAttribute(SPLASH_SKIP_HTML_ATTR)
    window.history.replaceState({}, '', '/audit')
    runInline(SPLASH_SKIP_BOOTSTRAP_SCRIPT)
    expect(document.documentElement.getAttribute(SPLASH_SKIP_HTML_ATTR)).toBe('1')
  })
})

describe('LOCALE_BOOTSTRAP_SCRIPT (inline, before paint)', () => {
  it('is valid JavaScript', () => {
    expect(() => new Function(LOCALE_BOOTSTRAP_SCRIPT)).not.toThrow()
  })

  it('on /he the path wins over cookie / storage and is persisted', () => {
    document.cookie = `${LOCALE_COOKIE}=ru; path=/`
    localStorage.setItem(LOCALE_STORAGE_KEY, 'ru')
    window.history.replaceState({}, '', '/he')
    runInline(LOCALE_BOOTSTRAP_SCRIPT)
    expect(document.documentElement.lang).toBe('he')
    expect(document.documentElement.dir).toBe('rtl')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('he')
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=he`)
    expect(document.documentElement.hasAttribute('data-locale-lock')).toBe(false)
  })

  it('on /ru the path wins over ?lang=', () => {
    window.history.replaceState({}, '', '/ru?lang=en')
    runInline(LOCALE_BOOTSTRAP_SCRIPT)
    expect(document.documentElement.lang).toBe('ru')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('EN URLs keep the old behaviour (cookie decides)', () => {
    document.cookie = `${LOCALE_COOKIE}=he; path=/`
    window.history.replaceState({}, '', '/audit')
    runInline(LOCALE_BOOTSTRAP_SCRIPT)
    expect(document.documentElement.lang).toBe('he')
    expect(document.documentElement.dir).toBe('rtl')
  })

  it('does not mistake look-alike paths for a locale prefix', () => {
    document.cookie = `${LOCALE_COOKIE}=en; path=/`
    window.history.replaceState({}, '', '/russia')
    runInline(LOCALE_BOOTSTRAP_SCRIPT)
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('scrollToHomeSection keeps the URL language', () => {
  const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
  afterEach(() => {
    if (prevBaked === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
    else process.env.NEXT_PUBLIC_LOCALE_ROUTES = prevBaked
    document.getElementById('faq')?.remove()
  })

  async function scrollOn(pathname: string) {
    const { scrollToHomeSection } = await import('@/lib/homeSectionScroll')
    const el = document.createElement('section')
    el.id = 'faq'
    el.scrollIntoView = vi.fn()
    document.body.appendChild(el)
    window.history.replaceState({}, '', pathname)
    scrollToHomeSection('faq', 'auto')
    return { el, url: `${window.location.pathname}${window.location.hash}` }
  }

  it('on /ru (flag on) stays on /ru#faq', async () => {
    process.env.NEXT_PUBLIC_LOCALE_ROUTES = 'ru,he'
    const { el, url } = await scrollOn('/ru')
    expect(url).toBe('/ru#faq')
    expect(el.scrollIntoView).toHaveBeenCalled()
  })

  it('on / keeps /#faq (unchanged EN behaviour)', async () => {
    process.env.NEXT_PUBLIC_LOCALE_ROUTES = 'ru,he'
    const { url } = await scrollOn('/')
    expect(url).toBe('/#faq')
  })
})
