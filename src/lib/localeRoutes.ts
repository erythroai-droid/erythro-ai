/**
 * Rollout switch for prefixed locale routes (`/ru/…`, `/he/…`).
 *
 * Env `LOCALE_ROUTES` — comma/space separated prefixed locales, e.g. `ru,he` or `he`.
 * Empty / unset / anything unknown = off: `/ru`, `/he` keep 404-ing, sitemap and hreflang
 * do not list them. EN paths never depend on this flag. Rollback = clear the env + redeploy.
 *
 * Server-side only by intent (proxy, layouts, sitemap). Not `NEXT_PUBLIC_*`: client code
 * learns the current locale from the URL, which can only be prefixed when the flag allows it.
 */
import {
  DEFAULT_LOCALE,
  PREFIXED_LOCALES,
  isPrefixedLocale,
  type PrefixedLocale,
  type SiteLocale,
} from '@/lib/localePath'

export const LOCALE_ROUTES_ENV = 'LOCALE_ROUTES'

type EnvLike = Record<string, string | undefined>

/** `"ru, HE ,en,xx"` → `['ru', 'he']` (known prefixed locales only, deduped, stable order). */
export function parseLocaleRoutes(raw: string | null | undefined): PrefixedLocale[] {
  if (!raw) return []
  const wanted = new Set(
    raw
      .split(/[\s,]+/)
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean),
  )
  return PREFIXED_LOCALES.filter((locale) => wanted.has(locale))
}

/** Prefixed locales switched on for this deployment. Default: none. */
export function enabledLocaleRoutes(env: EnvLike = process.env): PrefixedLocale[] {
  return parseLocaleRoutes(env[LOCALE_ROUTES_ENV])
}

/** EN is always routable; RU/HE only when listed in `LOCALE_ROUTES`. */
export function isLocaleRouteEnabled(
  locale: string | null | undefined,
  env: EnvLike = process.env,
): boolean {
  if (locale === DEFAULT_LOCALE) return true
  if (!isPrefixedLocale(locale)) return false
  return enabledLocaleRoutes(env).includes(locale)
}

/** Locales that have live URLs right now: `['en', …enabled]`. Use for sitemap / hreflang. */
export function routableLocales(env: EnvLike = process.env): SiteLocale[] {
  return [DEFAULT_LOCALE, ...enabledLocaleRoutes(env)]
}
