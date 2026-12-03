/**
 * Rollout switch + routing rules for prefixed locale routes (`/ru/…`, `/he/…`).
 * Plan: docs/architecture/locale-url-routing.md (§3.1, §3.11).
 *
 * Env `LOCALE_ROUTES` — comma/space separated prefixed locales, e.g. `ru,he` or `he`.
 * Empty / unset / unknown = off: `/ru`, `/he` keep 404-ing, nothing links to them.
 * EN paths never depend on this flag. Rollback = clear the env + redeploy.
 *
 * The value is baked in at BUILD time: `next.config.ts` maps `LOCALE_ROUTES` to
 * `NEXT_PUBLIC_LOCALE_ROUTES`, which Next inlines into the proxy, server and client bundles.
 * So proxy, SSG output (hreflang, static params) and the language switcher always agree;
 * changing the flag needs a redeploy (spike finding, Phase 0).
 *
 * Isomorphic: no Next imports, safe in proxy / server / client / tests.
 */
import {
  DEFAULT_LOCALE,
  PREFIXED_LOCALES,
  isLocalizablePath,
  isPrefixedLocale,
  isSiteLocale,
  localePath,
  parsePathLocale,
  stripLocalePrefix,
  type PrefixedLocale,
  type SiteLocale,
} from '@/lib/localePath'

export const LOCALE_ROUTES_ENV = 'LOCALE_ROUTES'
export const LOCALE_ROUTES_PUBLIC_ENV = 'NEXT_PUBLIC_LOCALE_ROUTES'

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

/**
 * Build-time flag value. Literal `process.env.NEXT_PUBLIC_…` access on purpose — Next only
 * inlines literal references (dynamic `process.env[name]` stays empty in the browser).
 */
function bakedLocaleRoutes(): string | undefined {
  return process.env.NEXT_PUBLIC_LOCALE_ROUTES
}

/**
 * Prefixed locales switched on for this deployment. Default: none.
 * Pass `env` only in tests / scripts (reads `LOCALE_ROUTES`, then the public mirror).
 */
export function enabledLocaleRoutes(env?: EnvLike): PrefixedLocale[] {
  if (env) return parseLocaleRoutes(env[LOCALE_ROUTES_ENV] ?? env[LOCALE_ROUTES_PUBLIC_ENV])
  return parseLocaleRoutes(bakedLocaleRoutes())
}

/** EN is always routable; RU/HE only when listed in `LOCALE_ROUTES`. */
export function isLocaleRouteEnabled(locale: string | null | undefined, env?: EnvLike): boolean {
  if (locale === DEFAULT_LOCALE) return true
  if (!isPrefixedLocale(locale)) return false
  return enabledLocaleRoutes(env).includes(locale)
}

/** Locales that have live URLs right now: `['en', …enabled]`. */
export function routableLocales(env?: EnvLike): SiteLocale[] {
  return [DEFAULT_LOCALE, ...enabledLocaleRoutes(env)]
}

/**
 * Sections whose RU/HE versions are ready (SSR in the URL language, metadata, links).
 * `/` = home page only (exact). Any other entry matches itself and its sub-paths.
 * Phase 1: home. Phase 3: about, contacts, legal (privacy / terms / accessibility).
 * Phase 4: services (`/services/{slug}`), portfolio (`/portfolio`, `/portfolio/{slug}`) — their
 * items additionally need a real translation (plan §3.7, `localeContent.ts`).
 * Phase 5: blog (`/blog`, `/blog/page/{n}`, `/blog/{slug}`) — posts and page counts per language
 * (`blogLocale.ts`). RSS: EN `/blog/rss.xml` outside `[locale]`, RU/HE `[locale]/blog/rss.xml`.
 * Phase 6: audit hub (`/audit`) and checkout (`/order/{slug}`, `/order/success`, `/order/cancel`).
 * Plan copy exists in every language (CMS + static fallback). The private report status page
 * `/audit/report/{id}` stays EN-URL only (`?lang=`, a service path in `localePath.ts`).
 * Add sections as their phases ship (plan §4).
 */
export const LOCALIZED_SECTIONS: readonly string[] = [
  '/',
  '/about',
  '/contacts',
  '/privacy',
  '/terms',
  '/accessibility',
  '/services',
  '/portfolio',
  '/blog',
  '/audit',
  '/order',
]

export function isLocalizedSection(
  path: string,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): boolean {
  const bare = stripLocalePrefix(path.split(/[?#]/)[0] || '/')
  // Service paths inside a section never get a prefix (`/audit/report/{id}` keeps `?lang=`,
  // `localePath.ts` NON_LOCALIZED_PREFIXES): `/ru/audit/report/1` 404s, as before Phase 6.
  if (!isLocalizablePath(bare)) return false
  return sections.some((section) =>
    section === '/' ? bare === '/' : bare === section || bare.startsWith(`${section}/`),
  )
}

/** True when `/{locale}{path}` is a live URL (flag on for the locale + section ready). */
export function hasLocaleRoute(
  locale: string | null | undefined,
  path: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): boolean {
  if (locale === DEFAULT_LOCALE) return true
  return isLocaleRouteEnabled(locale, env) && isLocalizedSection(path, sections)
}

/**
 * Locales in which `path` is a live URL right now (`['en']` while the flag is off, the section
 * is not ready or the path is not part of the frontend tree). Feeds hreflang / sitemap / llms.txt.
 * Pages with per-item translations (blog, portfolio — plan §3.7) must intersect this with the
 * translations that really exist.
 */
export function liveLocalesForPath(
  path: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): SiteLocale[] {
  const bare = stripLocalePrefix(path.split(/[?#]/)[0] || '/')
  if (!isLocaleRoutedPath(bare)) return [DEFAULT_LOCALE]
  return routableLocales(env).filter((locale) => hasLocaleRoute(locale, bare, env, sections))
}

/**
 * Locale of a live prefixed URL (`/ru` → `ru` while RU home is live), `en` for unprefixed and
 * `/en/…` paths, `null` for a prefixed path that is not live (it 404s as HTML too).
 * Used where the proxy's rewrite does not apply (markdown negotiation, Link header).
 */
export function liveUrlLocale(
  pathname: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): SiteLocale | null {
  const { prefix, path } = parsePathLocale(pathname)
  if (!prefix || prefix === DEFAULT_LOCALE) return DEFAULT_LOCALE
  return hasLocaleRoute(prefix, path, env, sections) ? prefix : null
}

/** `/` always; `/ru`, `/he` only while their home is live. Not `/en` (that one 308s). */
export function isLiveHomePath(
  pathname: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): boolean {
  if (pathname === '/') return true
  const { prefix, path } = parsePathLocale(pathname)
  return isPrefixedLocale(prefix) && path === '/' && hasLocaleRoute(prefix, '/', env, sections)
}

/**
 * Link target for a reader on a `locale` page: prefixed when that URL is live, otherwise the
 * EN (unprefixed) URL — the UI language then follows the locale cookie as before.
 * Non-site hrefs (external, `/api`, files, `#…`) pass through unchanged.
 */
export function routeHref(
  locale: SiteLocale,
  href: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): string {
  if (!isLocalizablePath(href)) return href
  const target = hasLocaleRoute(locale, href, env, sections) ? locale : DEFAULT_LOCALE
  return localePath(target, href)
}

/**
 * Absolute site URL in `locale` for links that leave the site's own pages (emails, ads LPs):
 * the prefixed URL (`https://erythro.ai/ru/audit`) when that version is live, otherwise the EN
 * URL with `?lang=` so the page still opens in that language (also for EN — it beats a stale
 * cookie). Service paths (`/unsubscribe`, `/audit/report/…`) always take the `?lang=` form.
 * Unknown `locale` → the plain EN URL. Plan §4 «Фаза 6», «Фаза 7».
 */
export function siteUrlInLocale(
  siteUrl: string,
  path: string,
  locale: string,
  env?: EnvLike,
): string {
  const base = siteUrl.replace(/\/+$/, '')
  const href = !path ? '/' : path.startsWith('/') ? path : `/${path}`
  if (!isSiteLocale(locale)) return `${base}${href}`
  if (locale !== DEFAULT_LOCALE) {
    const localized = routeHref(locale, href, env)
    if (localized !== routeHref(DEFAULT_LOCALE, href, env)) return `${base}${localized}`
  }
  try {
    const url = new URL(`${base}${href}`)
    url.searchParams.set('lang', locale)
    return url.toString()
  } catch {
    return `${base}${href}`
  }
}

/** `routeHref` for the locale of the URL the reader is on (`/he/…` → he, else en). */
export function routeHrefForPathname(
  pathname: string,
  href: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): string {
  return routeHref(parsePathLocale(pathname).locale, href, env, sections)
}

/**
 * Language switcher: URL to navigate to when the reader picks `next` on `pathname`,
 * or `null` when the URL stays the same (switch UI language in place, as today).
 */
export function localeSwitchTarget(
  pathname: string,
  next: SiteLocale,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): string | null {
  const { locale: current, path } = parsePathLocale(pathname)
  const currentUrl = localePath(current, path)
  const targetUrl = hasLocaleRoute(next, path, env, sections)
    ? localePath(next, path)
    : localePath(DEFAULT_LOCALE, path)
  return targetUrl === currentUrl ? null : targetUrl
}

/**
 * First path segments that are NOT part of the `(frontend)/[locale]` tree and must never be
 * rewritten to `/en/…`. Keep in sync with `src/app` (guarded by tests/int/localeProxy).
 * Segments starting with `_` or `.` (`/_next`, `/_vercel`, `/__nextjs_*`, `/.well-known`) are
 * skipped as well.
 */
export const NON_LOCALE_ROOT_SEGMENTS = [
  'api',
  'admin',
  'lp',
  'my-route',
  'openapi.json',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'favicon.ico',
] as const

/** Paths inside the frontend tree that live outside `[locale]` (file-like routes). */
export const NON_LOCALE_PATHS = ['/blog/rss.xml'] as const

/**
 * File routes whose EN version is in NON_LOCALE_PATHS but RU/HE versions live under `[locale]`
 * (`/ru/blog/rss.xml`). Dot paths skip the proxy in production; the route checks readiness too.
 */
export const LOCALIZED_FILE_PATHS = ['/blog/rss.xml'] as const

export function isLocaleRoutedPath(pathname: string): boolean {
  const path = pathname || '/'
  if ((NON_LOCALE_PATHS as readonly string[]).includes(path)) return false
  const first = path.split('/')[1] ?? ''
  if (!first) return true
  if (first.startsWith('_') || first.startsWith('.')) return false
  return !(NON_LOCALE_ROOT_SEGMENTS as readonly string[]).includes(first)
}

/** Internal path that renders the 404 page (`[locale]/[...slug]` → notFound()). */
export const LOCALE_NOT_FOUND_PATH = '/en/__locale-route-unavailable'

export type LocaleProxyDecision =
  | { type: 'pass' }
  | { type: 'rewrite'; pathname: string }
  | { type: 'redirect'; pathname: string }
  | { type: 'not-found'; pathname: string }

/**
 * What the proxy does with a main-site path (query is kept by the caller):
 * - not part of the frontend tree → `pass`
 * - `/en`, `/en/…` → `redirect` 308 to the unprefixed path (no EN duplicate)
 * - `/ru|he/…` live (flag + section ready) → `pass`; otherwise → `not-found` (404 as before)
 * - everything else → `rewrite` to `/en/…` (public URL unchanged)
 */
export function localeProxyDecision(
  pathname: string,
  env?: EnvLike,
  sections: readonly string[] = LOCALIZED_SECTIONS,
): LocaleProxyDecision {
  if (!isLocaleRoutedPath(pathname)) return { type: 'pass' }
  const { prefix, path } = parsePathLocale(pathname)
  if (prefix === DEFAULT_LOCALE) return { type: 'redirect', pathname: path }
  if (prefix) {
    // A file route (`/blog/rss.xml`) is live together with its section (`/blog`): dot paths are
    // never "localizable" themselves (`isLocalizablePath`).
    const isFile = (LOCALIZED_FILE_PATHS as readonly string[]).includes(path)
    const routePath = isFile ? path.slice(0, path.lastIndexOf('/')) || '/' : path
    if ((isFile || isLocaleRoutedPath(path)) && hasLocaleRoute(prefix, routePath, env, sections)) {
      return { type: 'pass' }
    }
    return { type: 'not-found', pathname: LOCALE_NOT_FOUND_PATH }
  }
  return { type: 'rewrite', pathname: path === '/' ? '/en' : `/en${path}` }
}

/**
 * Concrete paths to `revalidatePath()` for a public path: the path itself plus its rendered
 * `[locale]` variants (`/audit` → `/audit`, `/en/audit`, `/ru/audit`, `/he/audit`).
 * Non-frontend paths (`/sitemap.xml`, `/api/…`) are returned as-is.
 */
export function localeRevalidationPaths(path: string): string[] {
  const clean = path.split(/[?#]/)[0] || '/'
  if (!isLocaleRoutedPath(clean)) return [clean]
  const bare = stripLocalePrefix(clean)
  const out = new Set<string>([clean])
  for (const locale of [DEFAULT_LOCALE, ...PREFIXED_LOCALES]) {
    out.add(bare === '/' ? `/${locale}` : `/${locale}${bare}`)
  }
  return [...out]
}
