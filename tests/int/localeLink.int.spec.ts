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

afterEach(() => cleanup())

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
  it('localizes to the current URL locale or an explicit target', () => {
    pathnameRef.current = '/he/audit'
    const { result } = renderHook(() => useLocalePath())
    expect(result.current('/contacts')).toBe('/he/contacts')
    expect(result.current('/he/audit', 'en')).toBe('/audit')
    expect(result.current('/he/audit', 'ru')).toBe('/ru/audit')
    expect(result.current('https://example.com')).toBe('https://example.com')
  })
})

describe('LocaleLink', () => {
  it('keeps EN links unprefixed', () => {
    expect(hrefOf('/audit', React.createElement(LocaleLink, { href: '/contacts' }, 'x'))).toBe(
      '/contacts',
    )
  })

  it('prefixes links on RU/HE pages', () => {
    expect(hrefOf('/ru/audit', React.createElement(LocaleLink, { href: '/contacts' }, 'x'))).toBe(
      '/ru/contacts',
    )
    expect(hrefOf('/he', React.createElement(LocaleLink, { href: '/#cases' }, 'x'))).toBe(
      '/he#cases',
    )
  })

  it('honours an explicit locale (switcher) and leaves service links alone', () => {
    expect(
      hrefOf('/he/audit', React.createElement(LocaleLink, { href: '/he/audit', locale: 'en' }, 'x')),
    ).toBe('/audit')
    expect(hrefOf('/ru', React.createElement(LocaleLink, { href: '/api/contact' }, 'x'))).toBe(
      '/api/contact',
    )
  })

  it('localizes UrlObject pathnames', () => {
    expect(
      hrefOf(
        '/ru',
        React.createElement(LocaleLink, { href: { pathname: '/blog', search: '?page=2' } }, 'x'),
      ),
    ).toBe('/ru/blog?page=2')
  })
})
