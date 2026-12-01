/**
 * Which language versions of a CMS item really exist (plan §3.7, docs/architecture/locale-url-routing.md).
 *
 * A RU/HE page of a portfolio case or a service is served only when the item has its own copy in
 * that language — never an EN fallback under `/ru/…` / `/he/…` (duplicate / thin content).
 * EN is always available: it is the source language and the unprefixed URL.
 *
 * The live set of a page = these locales ∩ `liveLocalesForPath(path)` (flag + section ready).
 * Isomorphic: no Next imports, safe in server / client / tests.
 */
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SiteLocale } from '@/lib/localePath'
import { liveLocalesForPath } from '@/lib/localeRoutes'

type LocaleText = Record<string, string | undefined> | null | undefined

function filled(field: LocaleText, locale: SiteLocale): boolean {
  const value = field?.[locale]
  return typeof value === 'string' && value.trim().length > 0
}

/** EN + every locale where all `fields` have their own (non-empty) text. */
export function localesWithCopy(fields: readonly LocaleText[]): SiteLocale[] {
  return SUPPORTED_LOCALES.filter(
    (locale) => locale === DEFAULT_LOCALE || fields.every((field) => filled(field, locale)),
  )
}

/**
 * Portfolio case: title + card description in the language. Both survive the lean card query
 * (`getCachedPortfolioProjectCards`), so the grid, the detail page and the sitemap agree.
 * (`summary` is not used: the CMS mapper fills missing locales with the EN summary.)
 */
export function portfolioProjectLocales(project: {
  title: LocaleText
  description: LocaleText
}): SiteLocale[] {
  return localesWithCopy([project.title, project.description])
}

/** Service page: title + summary in the language. */
export function serviceLocales(service: { title: LocaleText; summary: LocaleText }): SiteLocale[] {
  return localesWithCopy([service.title, service.summary])
}

/**
 * Own (non-fallback) text of a localized field: `''` when the language has no copy.
 * Unlike `tLocale`, never returns the EN value for RU/HE — use it for RU/HE SEO fields.
 */
export function ownText(field: LocaleText, locale: SiteLocale): string {
  const value = field?.[locale]
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * `locale` prop for a `LocaleLink` to an item: `undefined` (follow the reader's URL language)
 * when the item exists in `urlLocale` or its translations are unknown, otherwise `'en'` —
 * so a link from `/ru/…` never points at a `/ru/portfolio/{untranslated}` 404.
 */
export function itemLinkLocale(
  urlLocale: SiteLocale,
  available: readonly SiteLocale[] | undefined,
): SiteLocale | undefined {
  if (!available || available.includes(urlLocale)) return undefined
  return DEFAULT_LOCALE
}

/** Locales in which `path` is a live URL AND the item behind it is translated. */
export function liveItemLocales(path: string, available: readonly SiteLocale[]): SiteLocale[] {
  return liveLocalesForPath(path).filter((locale) => available.includes(locale))
}
