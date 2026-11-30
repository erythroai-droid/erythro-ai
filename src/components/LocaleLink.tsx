'use client'

import React, { forwardRef, useCallback } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { parsePathLocale, type SiteLocale } from '@/lib/localePath'
import { routeHref } from '@/lib/localeRoutes'

/**
 * Locale of the current URL: `/ru/…` → `ru`, `/he/…` → `he`, anything else → `en`.
 * Works whether `usePathname()` returns the public path (`/audit`) or the
 * proxy-rewritten one (`/en/audit`) — both resolve to `en`, so SSR and hydration agree.
 * This is the URL language, not the UI language (EN URLs may show RU via cookie).
 */
export function usePathLocale(): SiteLocale {
  const pathname = usePathname() ?? '/'
  return parsePathLocale(pathname).locale
}

/**
 * `(href) => href for a reader of the current URL locale`. Prefixed only when that URL is
 * live (LOCALE_ROUTES + section ready, see `routeHref`), otherwise the EN URL — so links never
 * point at a 404. Pass `locale` to target another locale. Non-site hrefs pass through.
 */
export function useLocalePath(): (href: string, locale?: SiteLocale) => string {
  const current = usePathLocale()
  return useCallback(
    (href: string, locale?: SiteLocale) => routeHref(locale ?? current, href),
    [current],
  )
}

type NextLinkProps = React.ComponentProps<typeof Link>

export type LocaleLinkProps = Omit<NextLinkProps, 'href' | 'locale'> & {
  href: NextLinkProps['href']
  /** Target locale. Default: locale of the current URL. */
  locale?: SiteLocale
}

/**
 * `next/link` that keeps the reader in the URL locale when the target exists there:
 * on `/he` `<LocaleLink href="/">` renders `/he`; links to sections without a live HE URL stay EN.
 */
const LocaleLink = forwardRef<HTMLAnchorElement, LocaleLinkProps>(function LocaleLink(
  { href, locale, ...rest },
  ref,
) {
  const current = usePathLocale()
  const target = locale ?? current

  let localizedHref: NextLinkProps['href'] = href
  if (typeof href === 'string') {
    localizedHref = routeHref(target, href)
  } else if (href && typeof href === 'object' && typeof href.pathname === 'string') {
    localizedHref = { ...href, pathname: routeHref(target, href.pathname) }
  }

  return <Link ref={ref} href={localizedHref} {...rest} />
})

export default LocaleLink
