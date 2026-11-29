'use client'

import React, { forwardRef, useCallback } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { localePath, parsePathLocale, type SiteLocale } from '@/lib/localePath'

/**
 * Locale of the current URL: `/ru/…` → `ru`, `/he/…` → `he`, anything else → `en`.
 * Works whether `usePathname()` returns the public path (`/audit`) or the
 * proxy-rewritten one (`/en/audit`) — both resolve to `en`.
 */
export function usePathLocale(): SiteLocale {
  const pathname = usePathname() ?? '/'
  return parsePathLocale(pathname).locale
}

/**
 * `(href) => href in the current URL locale`. Pass `locale` to target another
 * locale (language switcher). Non-site hrefs (external, `/api`, files) pass through.
 */
export function useLocalePath(): (href: string, locale?: SiteLocale) => string {
  const current = usePathLocale()
  return useCallback((href: string, locale?: SiteLocale) => localePath(locale ?? current, href), [current])
}

type NextLinkProps = React.ComponentProps<typeof Link>

export type LocaleLinkProps = Omit<NextLinkProps, 'href' | 'locale'> & {
  href: NextLinkProps['href']
  /** Target locale. Default: locale of the current URL. */
  locale?: SiteLocale
}

/**
 * `next/link` that keeps the reader in the URL locale:
 * on `/he/…` `<LocaleLink href="/audit">` renders `/he/audit`, on EN pages `/audit`.
 */
const LocaleLink = forwardRef<HTMLAnchorElement, LocaleLinkProps>(function LocaleLink(
  { href, locale, ...rest },
  ref,
) {
  const current = usePathLocale()
  const target = locale ?? current

  let localizedHref: NextLinkProps['href'] = href
  if (typeof href === 'string') {
    localizedHref = localePath(target, href)
  } else if (href && typeof href === 'object' && typeof href.pathname === 'string') {
    localizedHref = { ...href, pathname: localePath(target, href.pathname) }
  }

  return <Link ref={ref} href={localizedHref} {...rest} />
})

export default LocaleLink
