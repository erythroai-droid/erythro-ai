import { describe, expect, it } from 'vitest'
import {
  LOCALE_ROUTES_ENV,
  enabledLocaleRoutes,
  isLocaleRouteEnabled,
  parseLocaleRoutes,
  routableLocales,
} from '@/lib/localeRoutes'

describe('parseLocaleRoutes', () => {
  it('is off by default', () => {
    expect(parseLocaleRoutes(undefined)).toEqual([])
    expect(parseLocaleRoutes(null)).toEqual([])
    expect(parseLocaleRoutes('')).toEqual([])
    expect(parseLocaleRoutes('   ')).toEqual([])
    expect(parseLocaleRoutes('off')).toEqual([])
    expect(parseLocaleRoutes('0')).toEqual([])
  })

  it('keeps known prefixed locales only, deduped, in stable order', () => {
    expect(parseLocaleRoutes('ru,he')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes('he,ru')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes(' HE , ru ,ru')).toEqual(['ru', 'he'])
    expect(parseLocaleRoutes('he')).toEqual(['he'])
    expect(parseLocaleRoutes('ru he')).toEqual(['ru', 'he'])
    // `en` has no prefix; unknown values are ignored.
    expect(parseLocaleRoutes('en,fr,de')).toEqual([])
  })
})

describe('env-driven helpers', () => {
  const off = {}
  const heOnly = { [LOCALE_ROUTES_ENV]: 'he' }
  const both = { [LOCALE_ROUTES_ENV]: 'ru,he' }

  it('enabledLocaleRoutes reads LOCALE_ROUTES', () => {
    expect(enabledLocaleRoutes(off)).toEqual([])
    expect(enabledLocaleRoutes(heOnly)).toEqual(['he'])
    expect(enabledLocaleRoutes(both)).toEqual(['ru', 'he'])
  })

  it('EN is always enabled; RU/HE only when listed', () => {
    expect(isLocaleRouteEnabled('en', off)).toBe(true)
    expect(isLocaleRouteEnabled('ru', off)).toBe(false)
    expect(isLocaleRouteEnabled('he', off)).toBe(false)
    expect(isLocaleRouteEnabled('he', heOnly)).toBe(true)
    expect(isLocaleRouteEnabled('ru', heOnly)).toBe(false)
    expect(isLocaleRouteEnabled('fr', both)).toBe(false)
    expect(isLocaleRouteEnabled(null, both)).toBe(false)
  })

  it('routableLocales = en + enabled', () => {
    expect(routableLocales(off)).toEqual(['en'])
    expect(routableLocales(heOnly)).toEqual(['en', 'he'])
    expect(routableLocales(both)).toEqual(['en', 'ru', 'he'])
  })

  it('is off in this test run unless LOCALE_ROUTES is set', () => {
    if (!process.env[LOCALE_ROUTES_ENV]) expect(enabledLocaleRoutes()).toEqual([])
  })
})
