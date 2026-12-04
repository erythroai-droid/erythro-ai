import { describe, expect, it } from 'vitest'
import {
  AUDIT_LP_HOSTS_BY_PRODUCT,
  auditLeadChannelFromHost,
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
  retiredLpLocaleFromHost,
} from '@/lib/auditLp'

describe('audit LP host / path lock', () => {
  it('knows retired free LP hosts (audit-*, audit-rus, leak-*) — proxy 301s them, /api still answers', () => {
    expect(retiredLpLocaleFromHost('audit-rus.erythro.ai')).toBe('ru')
    expect(retiredLpLocaleFromHost('AUDIT-EN.erythro.ai')).toBe('en')
    expect(retiredLpLocaleFromHost('leak-he.erythro.ai:443')).toBe('he')
    expect(retiredLpLocaleFromHost('ai-audit-ru.erythro.ai')).toBeNull()
    expect(retiredLpLocaleFromHost('audit-pro-ru.erythro.ai')).toBeNull()
    expect(auditLpLocaleFromHost('audit-ru.erythro.ai')).toBe('ru')
    expect(auditLpLocaleFromHost('erythro.ai')).toBeNull()
    expect(isAuditLpHost('audit-ru.erythro.ai')).toBe(true)
    expect(isAuditLpHost('leak-en.erythro.ai')).toBe(true)
    // No product page behind them any more.
    expect(auditLpTargetFromHost('audit-ru.erythro.ai')).toBeNull()
    expect(auditLpTargetFromHost('leak-en.erythro.ai')).toBeNull()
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
    expect(Object.keys(AUDIT_LP_HOSTS_BY_PRODUCT)).toEqual(['pro', 'diagnostic'])
    expect(auditLeadChannelFromHost('ai-audit-ru.erythro.ai')).toBe('leak_calc')
    expect(auditLeadChannelFromHost('leak-ru.erythro.ai')).toBe('leak_calc')
    expect(auditLeadChannelFromHost('audit-en.erythro.ai')).toBe('meta_ads')
    expect(auditLeadChannelFromHost('audit-pro-he.erythro.ai')).toBe('meta_ads')
    expect(auditLeadChannelFromHost('erythro.ai')).toBe('organic')
  })

  it('locks locale from paid product and AI-audit landing paths', () => {
    // Old free / calc pages are removed.
    expect(auditLpLocaleFromPathname('/lp/audit/ru')).toBeNull()
    expect(auditLpTargetFromPathname('/lp/audit/calc/he')).toBeNull()
    expect(auditLpTargetFromPathname('/lp/audit/pro/en')).toEqual({
      product: 'pro',
      locale: 'en',
    })
    expect(auditLpTargetFromPathname('/lp/audit/diagnostic/ru')).toEqual({
      product: 'diagnostic',
      locale: 'ru',
    })
    expect(leakLpLocaleFromPathname('/lp/audit/leak/he')).toBe('he')
    expect(auditLpLocaleFromPathname('/lp/audit/leak/ru')).toBe('ru')
    expect(auditLpTargetFromPathname('/lp/audit/leak/en')).toBeNull()
    expect(leakLpLocaleFromHost('ai-audit-he.erythro.ai')).toBe('he')
    expect(auditLpLocaleFromPathname('/audit')).toBeNull()
    expect(auditLpTargetFromPathname('/lp/audit/pro')).toBeNull()
  })

  it('marks only the AI-audit landing as indexable; pro / diagnostic stay closed', () => {
    expect(isIndexableAuditLpProduct('leak')).toBe(true)
    expect(isIndexableAuditLpProduct('pro')).toBe(false)
    expect(isIndexableAuditLpProduct('diagnostic')).toBe(false)
  })

  it('builds internal paths and canonical LP URLs', () => {
    expect(auditLpInternalPath('pro', 'en')).toBe('/lp/audit/pro/en')
    expect(auditLpInternalPath('diagnostic', 'he')).toBe('/lp/audit/diagnostic/he')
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
