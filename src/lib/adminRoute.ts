/**
 * Payload admin URL.
 *
 * The admin lives in `src/app/(payload)/admin` (folder name is fixed), but its public
 * address comes from `PAYLOAD_ADMIN_ROUTE` (server-only env, never `NEXT_PUBLIC_`):
 * the repo is public, so the real path must not be in code or in client bundles.
 *
 * When the env is set, `src/proxy.ts` rewrites `<route>/…` → `/admin/…` (address bar
 * unchanged) and answers the plain `/admin` with the site 404.
 * Not set or invalid → the admin stays at `/admin`, as before.
 *
 * Links in code keep the canonical `/admin/…` form and pass through `withAdminRoute()`
 * with the live route: `useConfig().config.routes.admin` on the client,
 * `payload.config.routes.admin` in server components, `serverAdminRoute()` elsewhere.
 */

export const DEFAULT_ADMIN_ROUTE = '/admin'

/** First path segments the site already uses; the admin must not shadow them. */
const RESERVED_SEGMENTS = new Set([
  'admin',
  'api',
  '_next',
  'en',
  'ru',
  'he',
  'lp',
  'audit',
  'blog',
  'order',
  'services',
  'portfolio',
  'about',
  'contacts',
  'privacy',
  'terms',
  'accessibility',
  'unsubscribe',
  'my-route',
  'robots.txt',
  'sitemap.xml',
])

/** `" Panel-x7/ "` → `/panel-x7`; anything not a single safe segment → `/admin`. */
export function normalizeAdminRoute(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().replace(/^\/+|\/+$/g, '').toLowerCase()
  if (!value) return DEFAULT_ADMIN_ROUTE
  if (!/^[a-z0-9][a-z0-9_-]{2,63}$/.test(value)) return DEFAULT_ADMIN_ROUTE
  if (RESERVED_SEGMENTS.has(value)) return DEFAULT_ADMIN_ROUTE
  return `/${value}`
}

/** Server-only: the configured admin route (`/admin` when the env is unset). */
export function serverAdminRoute(): string {
  return normalizeAdminRoute(process.env.PAYLOAD_ADMIN_ROUTE)
}

/** True for `route` itself and anything under `route/`. */
export function isUnderRoute(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`)
}

/** Swap the canonical `/admin` prefix of an in-code link for the live admin route. */
export function withAdminRoute(href: string, adminRoute: string | null | undefined): string {
  const route = adminRoute && adminRoute.startsWith('/') ? adminRoute.replace(/\/+$/, '') : ''
  if (!route || route === DEFAULT_ADMIN_ROUTE) return href
  if (href === DEFAULT_ADMIN_ROUTE) return route
  if (href.startsWith(`${DEFAULT_ADMIN_ROUTE}/`) || href.startsWith(`${DEFAULT_ADMIN_ROUTE}?`)) {
    return `${route}${href.slice(DEFAULT_ADMIN_ROUTE.length)}`
  }
  return href
}
