import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, renderHook } from '@testing-library/react'

const pathnameRef = { current: '/' }

vi.mock('next/navigation', () => ({
  usePathname: () => pathnameRef.current,
}))

vi.mock('next/link', () => ({
  default: React.forwardRef<HTMLAnchorElement, { href: unknown; children?: React.ReactNode }>(
    function MockLink({ href, children, ...rest }, ref) {
      const value =
        typeof href === 'string'
          ? href
          : `${(href as { pathname?: string }).pathname ?? ''}${
              (href as { search?: string }).search ?? ''
            }`
      return React.createElement('a', { ...rest, href: value, ref }, children)
    },
  ),
}))

const { default: LocaleLink, useLocalePath, usePathLocale } = await import(
  '@/components/LocaleLink'
)

function hrefOf(pathname: string, element: React.ReactElement): string | null {
  pathnameRef.current = pathname
  const { container } = render(element)
  return container.querySelector('a')?.getAttribute('href') ?? null
}

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}

afterEach(() => {
  cleanup()
  setFlag(prevBaked)
})

describe('usePathLocale', () => {
  it('reads the locale from the URL (public or rewritten EN path)', () => {
    for (const [pathname, expected] of [
      ['/', 'en'],
      ['/audit', 'en'],
      ['/en/audit', 'en'],
      ['/ru', 'ru'],
      ['/he/blog/x', 'he'],
    ] as const) {
      pathnameRef.current = pathname
      const { result } = renderHook(() => usePathLocale())
      expect(result.current).toBe(expected)
    }
  })
})

describe('useLocalePath', () => {
  it('flag on: prefixes only live URLs, service paths stay EN', () => {
    setFlag('ru,he')
    pathnameRef.current = '/he'
    const { result } = renderHook(() => useLocalePath())
    expect(result.current('/')).toBe('/he')
    expect(result.current('/#cases')).toBe('/he#cases')
    expect(result.current('/contacts')).toBe('/he/contacts')
    expect(result.current('/accessibility')).toBe('/he/accessibility')
    expect(result.current('/audit')).toBe('/he/audit')
    expect(result.current('/audit/report/1?k=x')).toBe('/audit/report/1?k=x')
    expect(result.current('/he', 'en')).toBe('/')
    expect(result.current('/he', 'ru')).toBe('/ru')
    expect(result.current('https://example.com')).toBe('https://example.com')
  })

  it('flag off: never prefixes', () => {
    setFlag(undefined)
    pathnameRef.current = '/he'
    const { result } = renderHook(() => useLocalePath())
    expect(result.current('/')).toBe('/')
    expect(result.current('/', 'ru')).toBe('/')
  })
})

describe('LocaleLink', () => {
  it('keeps EN links unprefixed', () => {
    expect(hrefOf('/audit', React.createElement(LocaleLink, { href: '/contacts' }, 'x'))).toBe(
      '/contacts',
    )
  })

  it('flag on: keeps live links in the URL locale, unready sections on EN URLs', () => {
    setFlag('ru,he')
    expect(hrefOf('/ru', React.createElement(LocaleLink, { href: '/' }, 'x'))).toBe('/ru')
    expect(hrefOf('/he', React.createElement(LocaleLink, { href: '/#cases' }, 'x'))).toBe(
      '/he#cases',
    )
    expect(hrefOf('/ru', React.createElement(LocaleLink, { href: '/contacts' }, 'x'))).toBe(
      '/ru/contacts',
    )
    expect(hrefOf('/ru/about', React.createElement(LocaleLink, { href: '/privacy' }, 'x'))).toBe(
      '/ru/privacy',
    )
    expect(hrefOf('/ru', React.createElement(LocaleLink, { href: '/audit' }, 'x'))).toBe('/ru/audit')
    expect(
      hrefOf('/ru', React.createElement(LocaleLink, { href: '/audit/report/1?k=x' }, 'x')),
    ).toBe('/audit/report/1?k=x')
  })

  it('flag off: same hrefs as plain next/link', () => {
    setFlag(undefined)
    expect(hrefOf('/ru', React.createElement(LocaleLink, { href: '/' }, 'x'))).toBe('/')
    expect(hrefOf('/he', React.createElement(LocaleLink, { href: '/#cases' }, 'x'))).toBe(
      '/#cases',
    )
  })

  it('honours an explicit locale (switcher) and leaves service links alone', () => {
    setFlag('ru,he')
    expect(
      hrefOf('/he', React.createElement(LocaleLink, { href: '/he', locale: 'en' }, 'x')),
    ).toBe('/')
    expect(hrefOf('/ru', React.createElement(LocaleLink, { href: '/api/contact' }, 'x'))).toBe(
      '/api/contact',
    )
  })

  it('localizes UrlObject pathnames', () => {
    setFlag('ru,he')
    expect(
      hrefOf(
        '/ru',
        React.createElement(LocaleLink, { href: { pathname: '/', search: '?x=1' } }, 'x'),
      ),
    ).toBe('/ru?x=1')
    expect(
      hrefOf(
        '/ru',
        React.createElement(LocaleLink, { href: { pathname: '/blog', search: '?page=2' } }, 'x'),
      ),
    ).toBe('/ru/blog?page=2')
    // Phase 6: the audit hub is live in RU too; a service path keeps its EN pathname
    expect(
      hrefOf(
        '/ru',
        React.createElement(LocaleLink, { href: { pathname: '/audit', search: '?x=1' } }, 'x'),
      ),
    ).toBe('/ru/audit?x=1')
    expect(
      hrefOf(
        '/ru',
        React.createElement(LocaleLink, { href: { pathname: '/unsubscribe', search: '?t=1' } }, 'x'),
      ),
    ).toBe('/unsubscribe?t=1')
  })
})
