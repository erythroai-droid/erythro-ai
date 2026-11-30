/**
 * GA4 `page_language` — language of the page version the URL serves, not the UI language
 * (on EN URLs the UI may still follow the cookie). Lets GA4 / Looker split traffic by language
 * version (plan: docs/architecture/locale-url-routing.md §3.10).
 *
 * - Ads / audit LP hosts (`ai-audit-ru.erythro.ai/`): the host-locked locale, rendered by the LP
 *   layout as `<html data-locale-lock="ru">`.
 * - Main site: the path prefix (`/ru…` → ru, `/he…` → he), everything else → en.
 *
 * Switching `/` ↔ `/ru` ↔ `/he` is a full navigation (root param changes), so the value set on
 * `gtag('config')` stays right for every page_view of that document.
 * GA4 Admin: register an event-scoped custom dimension `page_language` to see it in reports.
 */
import { isSiteLocale, parsePathLocale, type SiteLocale } from '@/lib/localePath'

export const PAGE_LANGUAGE_PARAM = 'page_language'

export function pageLanguageFor(pathname: string, localeLock?: string | null): SiteLocale {
  if (isSiteLocale(localeLock)) return localeLock
  return parsePathLocale(pathname || '/').locale
}

/** `{ page_language }` for `gtag('config', GA_ID, …)`; `{}` outside the browser. */
export function readPageLanguageConfigParams(): Record<string, string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return {}
  const lock = document.documentElement.getAttribute('data-locale-lock')
  return { [PAGE_LANGUAGE_PARAM]: pageLanguageFor(window.location.pathname, lock) }
}

/**
 * Same rule as an inline JS expression for `<Script>` strings (no imports there).
 * Must match `pageLanguageFor` (guarded by tests/int/analyticsPageLanguage).
 */
export const PAGE_LANGUAGE_INLINE_EXPR =
  "(function(){var l=document.documentElement.getAttribute('data-locale-lock');" +
  "if(l==='en'||l==='ru'||l==='he')return l;" +
  "return (location.pathname.match(/^\\/(ru|he)(?:\\/|$)/)||[])[1]||'en';})()"
