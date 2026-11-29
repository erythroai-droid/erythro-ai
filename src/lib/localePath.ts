/**
 * Locale URL math for the main site (plan: docs/architecture/locale-url-routing.md).
 *
 * Public URLs: EN has no prefix (`/audit`), RU/HE live under `/ru/…`, `/he/…`.
 * `/en/…` is never emitted (the proxy will 308 it to the unprefixed path).
 * Slugs stay English in every locale.
 *
 * Pure and isomorphic: safe in the proxy, server components, client components and tests.
 * Whether `/ru` / `/he` routes are actually served is a separate switch — see `localeRoutes.ts`.
 */
import { SUPPORTED_LOCALES, isSiteLocale, type SiteLocale } from '@/lib/sitePrefs'
import { canonicalSiteOrigin } from '@/lib/vercelHost'

export { SUPPORTED_LOCALES, isSiteLocale, type SiteLocale }

/** Locale served without a path prefix (and used for `x-default`). */
export const DEFAULT_LOCALE: SiteLocale = 'en'

/** Locales that get a `/{locale}` path prefix. */
export const PREFIXED_LOCALES = ['ru', 'he'] as const satisfies readonly SiteLocale[]
export type PrefixedLocale = (typeof PREFIXED_LOCALES)[number]

export function isPrefixedLocale(value: string | null | undefined): value is PrefixedLocale {
  return !!value && (PREFIXED_LOCALES as readonly string[]).includes(value)
}

/**
 * Paths that never get a locale prefix: APIs, admin, Next internals, ads LP internals,
 * well-known files, personal links (`/audit/report/…`, `/unsubscribe`).
 * Matched on whole segments (`/api` and `/api/…`, not `/apiary`).
 */
const NON_LOCALIZED_PREFIXES = [
  '/api',
  '/admin',
  '/_next',
  '/lp',
  '/.well-known',
  '/unsubscribe',
  '/audit/report',
  '/my-route',
] as const

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** `/a/b/` → `/a/b`; `` → `/`. Does not touch the root `/`. */
function normalizePathname(pathname: string): string {
  let p = pathname || '/'
  if (!p.startsWith('/')) p = `/${p}`
  if (p.length > 1) p = p.replace(/\/+$/, '')
  return p || '/'
}

/** Split `"/audit?x=1#faq"` → `["/audit", "?x=1#faq"]`. */
function splitSuffix(href: string): [string, string] {
  const idx = href.search(/[?#]/)
  if (idx === -1) return [href, '']
  return [href.slice(0, idx), href.slice(idx)]
}

/**
 * Locale named by the first path segment (`/ru`, `/he/audit`, `/en/blog`), or `null`
 * when the path has no locale prefix. Case-sensitive: `/RU` is not a prefix.
 */
export function pathLocalePrefix(pathname: string): SiteLocale | null {
  const first = normalizePathname(pathname).split('/')[1] ?? ''
  return isSiteLocale(first) ? first : null
}

export type ParsedLocalePath = {
  /** Effective locale of the URL (`en` when there is no prefix). */
  locale: SiteLocale
  /** Prefix found in the URL (`en` for a legacy `/en/…`), or `null`. */
  prefix: SiteLocale | null
  /** Path without the locale prefix, normalized (`/`, `/audit`). */
  path: string
}

export function parsePathLocale(pathname: string): ParsedLocalePath {
  const normalized = normalizePathname(pathname)
  const prefix = pathLocalePrefix(normalized)
  if (!prefix) return { locale: DEFAULT_LOCALE, prefix: null, path: normalized }
  const rest = normalized.slice(prefix.length + 1)
  return { locale: prefix, prefix, path: normalizePathname(rest || '/') }
}

/** `/ru/audit` → `/audit`; `/he` → `/`; `/en/blog` → `/blog`; `/russia` → `/russia`. */
export function stripLocalePrefix(pathname: string): string {
  return parsePathLocale(pathname).path
}

/**
 * True for root-relative site paths that should carry the locale prefix.
 * False for external / protocol-relative URLs, `mailto:` etc., relative refs,
 * service paths (see `NON_LOCALIZED_PREFIXES`) and files (`/llms.txt`, `/images/x.png`).
 */
export function isLocalizablePath(href: string): boolean {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return false
  const [rawPath] = splitSuffix(href)
  const path = stripLocalePrefix(rawPath)
  if (NON_LOCALIZED_PREFIXES.some((prefix) => matchesPrefix(path, prefix))) return false
  const last = path.split('/').pop() ?? ''
  if (last.includes('.')) return false
  return true
}

/**
 * Public path of `href` in `locale`. Keeps query and hash, drops any existing locale prefix.
 *
 * - `localePath('en', '/audit')` → `/audit`
 * - `localePath('ru', '/audit')` → `/ru/audit`
 * - `localePath('he', '/')` → `/he`
 * - `localePath('ru', '/he/blog?page=2#top')` → `/ru/blog?page=2#top`
 * - `localePath('ru', '/#cases')` → `/ru#cases`
 * - `localePath('ru', '/api/contact')` → `/api/contact` (not localizable, unchanged)
 * - `localePath('ru', 'https://example.com')` → unchanged
 */
export function localePath(locale: SiteLocale, href: string): string {
  if (!isLocalizablePath(href)) return href
  const [rawPath, suffix] = splitSuffix(href)
  const path = stripLocalePrefix(rawPath)
  if (locale === DEFAULT_LOCALE || !isPrefixedLocale(locale)) return `${path}${suffix}`
  const prefixed = path === '/' ? `/${locale}` : `/${locale}${path}`
  return `${prefixed}${suffix}`
}

/** Absolute URL of `path` in `locale` on the canonical origin (`https://erythro.ai`). */
export function absoluteLocaleUrl(
  locale: SiteLocale,
  path: string,
  origin: string = canonicalSiteOrigin(),
): string {
  const base = origin.replace(/\/+$/, '')
  const localized = localePath(locale, normalizePathname(stripLocalePrefix(path)))
  return localized === '/' ? base : `${base}${localized}`
}

export type LocaleAlternates = {
  /** Self-canonical URL of the current locale version. */
  canonical: string
  /** hreflang map (`en`, `ru`, `he`, `x-default`) — only for available versions. */
  languages: Record<string, string>
}

export type BuildLocaleAlternatesOptions = {
  /** Locale of the page being rendered (canonical points at it). Default: `en`. */
  currentLocale?: SiteLocale
  /** Origin for absolute URLs. Default: canonical site origin. */
  origin?: string
}

/**
 * Canonical + hreflang for a page that exists in `availableLocales`.
 * Pass only versions that really exist AND are switched on by `LOCALE_ROUTES`
 * (see `routableLocales`) — never list a translation that 404s.
 * `x-default` = EN version, emitted only when EN is available.
 */
export function buildLocaleAlternates(
  path: string,
  availableLocales: readonly SiteLocale[] = SUPPORTED_LOCALES,
  options: BuildLocaleAlternatesOptions = {},
): LocaleAlternates {
  const origin = options.origin ?? canonicalSiteOrigin()
  const currentLocale = options.currentLocale ?? DEFAULT_LOCALE
  const basePath = stripLocalePrefix(path)
  const available = SUPPORTED_LOCALES.filter((locale) => availableLocales.includes(locale))

  const languages: Record<string, string> = {}
  for (const locale of available) {
    languages[locale] = absoluteLocaleUrl(locale, basePath, origin)
  }
  if (available.includes(DEFAULT_LOCALE)) {
    languages['x-default'] = absoluteLocaleUrl(DEFAULT_LOCALE, basePath, origin)
  }

  return {
    canonical: absoluteLocaleUrl(currentLocale, basePath, origin),
    languages,
  }
}
