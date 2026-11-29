import { describe, expect, it } from 'vitest'
import {
  AUDIT_LP_HOST_BY_LOCALE,
  AUDIT_LP_HOSTS_BY_PRODUCT,
  auditLeadChannelFromHost,
  buildLeakCalcResultsUrl,
  auditLpCanonicalUrl,
  auditLpInternalPath,
  auditLpLocaleFromHost,
  auditLpLocaleFromPathname,
  auditLpPlanSlug,
  auditLpTargetFromHost,
  auditLpTargetFromPathname,
  isAuditLpHost,
  isIndexableAuditLpProduct,
  leakLpLocaleFromHost,
  leakLpLocaleFromPathname,
  mainSiteUrl,
} from '@/lib/auditLp'

describe('audit LP host / path lock', () => {
  it('maps production hosts to fixed locales (free)', () => {
    expect(auditLpLocaleFromHost('audit-rus.erythro.ai')).toBe('ru')
    expect(auditLpLocaleFromHost('audit-ru.erythro.ai')).toBe('ru')
    expect(auditLpLocaleFromHost('AUDIT-EN.erythro.ai')).toBe('en')
    expect(auditLpLocaleFromHost('audit-he.erythro.ai:443')).toBe('he')
    expect(auditLpLocaleFromHost('erythro.ai')).toBeNull()
    expect(isAuditLpHost(AUDIT_LP_HOST_BY_LOCALE.ru)).toBe(true)
    expect(AUDIT_LP_HOST_BY_LOCALE.ru).toBe('audit-ru.erythro.ai')
  })

  it('maps pro / diagnostic hosts before free labels', () => {
    expect(auditLpTargetFromHost('audit-pro-en.erythro.ai')).toEqual({
      product: 'pro',
      locale: 'en',
    })
    expect(auditLpTargetFromHost('audit-pro-ru.erythro.ai')).toEqual({
      product: 'pro',
      locale: 'ru',
    })
    expect(auditLpTargetFromHost('audit-diag-he.erythro.ai')).toEqual({
      product: 'diagnostic',
      locale: 'he',
    })
    expect(AUDIT_LP_HOSTS_BY_PRODUCT.pro.ru).toBe('audit-pro-ru.erythro.ai')
    expect(AUDIT_LP_HOSTS_BY_PRODUCT.diagnostic.en).toBe('audit-diag-en.erythro.ai')
    expect(AUDIT_LP_HOSTS_BY_PRODUCT.calc.ru).toBe('leak-ru.erythro.ai')
    expect(auditLpTargetFromHost('leak-en.erythro.ai')).toEqual({
      product: 'calc',
      locale: 'en',
    })
    expect(auditLeadChannelFromHost('leak-ru.erythro.ai')).toBe('leak_calc')
    expect(auditLeadChannelFromHost('audit-en.erythro.ai')).toBe('meta_ads')
    expect(auditLeadChannelFromHost('erythro.ai')).toBe('organic')
    expect(
      buildLeakCalcResultsUrl({
        locale: 'ru',
        submissionId: 42,
        token: 'abc',
        revenue: 50_000,
        clients: 120,
      }),
    ).toBe('https://leak-ru.erythro.ai/?report=42&k=abc&rev=50000&clients=120')
  })

  it('locks locale from /lp/audit/{locale} and paid product paths', () => {
    expect(auditLpLocaleFromPathname('/lp/audit/ru')).toBe('ru')
    expect(auditLpLocaleFromPathname('/lp/audit/he/')).toBe('he')
    expect(auditLpTargetFromPathname('/lp/audit/pro/en')).toEqual({
      product: 'pro',
      locale: 'en',
    })
    expect(auditLpTargetFromPathname('/lp/audit/diagnostic/ru')).toEqual({
      product: 'diagnostic',
      locale: 'ru',
    })
    expect(auditLpTargetFromPathname('/lp/audit/calc/he')).toEqual({
      product: 'calc',
      locale: 'he',
    })
    expect(leakLpLocaleFromPathname('/lp/audit/leak/he')).toBe('he')
    expect(auditLpLocaleFromPathname('/lp/audit/leak/ru')).toBe('ru')
    expect(auditLpTargetFromPathname('/lp/audit/leak/en')).toBeNull()
    expect(leakLpLocaleFromHost('ai-audit-he.erythro.ai')).toBe('he')
    expect(auditLpLocaleFromPathname('/audit')).toBeNull()
    expect(auditLpTargetFromPathname('/lp/audit/pro')).toBeNull()
  })

  it('marks only the AI-audit landing as indexable; retired free / calc and pro / diagnostic stay closed', () => {
    expect(isIndexableAuditLpProduct('leak')).toBe(true)
    expect(isIndexableAuditLpProduct('free')).toBe(false)
    expect(isIndexableAuditLpProduct('calc')).toBe(false)
    expect(isIndexableAuditLpProduct('pro')).toBe(false)
    expect(isIndexableAuditLpProduct('diagnostic')).toBe(false)
  })

  it('builds internal paths and canonical LP URLs', () => {
    expect(auditLpInternalPath('free', 'ru')).toBe('/lp/audit/ru')
    expect(auditLpInternalPath('pro', 'en')).toBe('/lp/audit/pro/en')
    expect(auditLpInternalPath('diagnostic', 'he')).toBe('/lp/audit/diagnostic/he')
    expect(auditLpCanonicalUrl('ru')).toBe('https://audit-ru.erythro.ai/')
    expect(auditLpCanonicalUrl('ru', 'pro')).toBe('https://audit-pro-ru.erythro.ai/')
    expect(auditLpCanonicalUrl('en', 'diagnostic')).toBe('https://audit-diag-en.erythro.ai/')
    expect(mainSiteUrl('/privacy')).toBe('https://erythro.ai/privacy')
    expect(mainSiteUrl('/audit/report/1?k=abc')).toContain('https://erythro.ai/audit/report/1?k=abc')
  })

  it('maps paid products to Grow plan slugs', () => {
    expect(auditLpPlanSlug('pro')).toBe('audit-pro')
    expect(auditLpPlanSlug('diagnostic')).toBe('audit-diagnostic')
  })
})
