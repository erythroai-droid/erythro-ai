import { notFound } from 'next/navigation'
import { isSiteLocale, type SiteLocale } from '@/lib/localePath'
import { hasLocaleRoute, routableLocales } from '@/lib/localeRoutes'

export type LocaleRouteParams = Promise<{ locale: string }>

/**
 * Locale of a page under `(frontend)/[locale]`, or `notFound()`.
 *
 * The proxy only lets `en` (via rewrite) and live `/ru|he/…` URLs through, but paths with a dot
 * (`/wp-login.php`, `/x.y/audit`) skip the proxy matcher and land here with `[locale] = 'x.y'`.
 * Without this guard they would render the home / section page with 200.
 * Never call `notFound()` in the `[locale]` root layout itself — there is no 404 boundary above
 * it (Next `NoFallbackError` → 500, Phase 0 spike).
 *
 * `section` = the page's section path (`/`, `/audit`, `/blog`) for the readiness check.
 */
export async function requireRouteLocale(
  params: LocaleRouteParams,
  section: string,
): Promise<SiteLocale> {
  const { locale } = await params
  if (!isSiteLocale(locale) || !hasLocaleRoute(locale, section)) notFound()
  return locale
}

/** `generateStaticParams` for the `[locale]` root layout: EN + locales switched on by the flag. */
export function localeStaticParams(): { locale: SiteLocale }[] {
  return routableLocales().map((locale) => ({ locale }))
}
