/**
 * Locale URL routing — Phase 7: site links in emails follow the email language.
 * Plan: docs/architecture/locale-url-routing.md §4 «Фаза 7».
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { siteUrlInLocale } from '@/lib/localeRoutes'
import { mainSiteUrlWithLang } from '@/lib/auditLp'
import { buildProOfferCheckoutUrl, buildProOfferEmail } from '@/lib/auditProOffer'
import { buildClientAckEmail } from '@/lib/contactNotification'
import { verifyProOfferCheckoutAccess } from '@/lib/proOfferCheckoutAccess'

const prevBaked = process.env.NEXT_PUBLIC_LOCALE_ROUTES
const prevSecret = process.env.PAYLOAD_SECRET
function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_LOCALE_ROUTES
  else process.env.NEXT_PUBLIC_LOCALE_ROUTES = value
}
beforeEach(() => {
  process.env.PAYLOAD_SECRET = 'test-locale-emails-secret'
})
afterEach(() => {
  setFlag(prevBaked)
  if (prevSecret === undefined) delete process.env.PAYLOAD_SECRET
  else process.env.PAYLOAD_SECRET = prevSecret
})

const SITE = 'https://erythro.ai'

describe('siteUrlInLocale', () => {
  it('flag on: prefixed URL for live sections, query kept', () => {
    setFlag('ru,he')
    expect(siteUrlInLocale(SITE, '/', 'ru')).toBe('https://erythro.ai/ru')
    expect(siteUrlInLocale(`${SITE}/`, '/services/development', 'he')).toBe(
      'https://erythro.ai/he/services/development',
    )
    expect(siteUrlInLocale(SITE, '/order/audit-pro-ads?t=a.b.c', 'ru')).toBe(
      'https://erythro.ai/ru/order/audit-pro-ads?t=a.b.c',
    )
  })

  it('EN, service paths and flag off: EN URL with ?lang=', () => {
    setFlag('ru,he')
    expect(siteUrlInLocale(SITE, '/audit', 'en')).toBe('https://erythro.ai/audit?lang=en')
    expect(siteUrlInLocale(SITE, '/unsubscribe?t=x', 'ru')).toBe(
      'https://erythro.ai/unsubscribe?t=x&lang=ru',
    )
    expect(siteUrlInLocale(SITE, '/audit/report/7?k=x', 'he')).toBe(
      'https://erythro.ai/audit/report/7?k=x&lang=he',
    )
    setFlag(undefined)
    expect(siteUrlInLocale(SITE, '/services/development', 'ru')).toBe(
      'https://erythro.ai/services/development?lang=ru',
    )
    expect(siteUrlInLocale(SITE, '/', 'he')).toBe('https://erythro.ai/?lang=he')
  })

  it('unknown locale → plain EN URL; the LP helper is the same rule', () => {
    setFlag('ru,he')
    expect(siteUrlInLocale(SITE, 'privacy', 'xx')).toBe('https://erythro.ai/privacy')
    expect(mainSiteUrlWithLang('/', 'he')).toBe('https://erythro.ai/he')
    expect(mainSiteUrlWithLang('/terms', 'en')).toBe('https://erythro.ai/terms?lang=en')
  })
})

describe('Pro offer emails', () => {
  it('flag on: checkout link is the prefixed promo URL, token still verifies', () => {
    setFlag('ru,he')
    const url = buildProOfferCheckoutUrl('he', 42)
    expect(url.startsWith('https://erythro.ai/he/order/audit-pro-ads?t=')).toBe(true)
    const parsed = new URL(url)
    expect(parsed.searchParams.get('lang')).toBeNull()
    expect(verifyProOfferCheckoutAccess(parsed.searchParams.get('t'))?.submissionId).toBe('42')
  })

  it('EN and flag off: EN promo URL with ?lang= (as before)', () => {
    setFlag('ru,he')
    const en = new URL(buildProOfferCheckoutUrl('en', 5))
    expect(en.pathname).toBe('/order/audit-pro-ads')
    expect(en.searchParams.get('lang')).toBe('en')
    setFlag(undefined)
    const ru = new URL(buildProOfferCheckoutUrl('ru', 5))
    expect(ru.pathname).toBe('/order/audit-pro-ads')
    expect(ru.searchParams.get('lang')).toBe('ru')
    expect(verifyProOfferCheckoutAccess(ru.searchParams.get('t'))?.submissionId).toBe('5')
  })

  it('flag on: services, home and logo links in RU; unsubscribe and report stay EN-URL', () => {
    setFlag('ru,he')
    const mail = buildProOfferEmail({
      email: 'ivan@example.com',
      locale: 'ru',
      // paid_dev: the CTA is the development page (as in trySendPaidAuditDevOffer).
      checkoutUrl: siteUrlInLocale(SITE, '/services/development', 'ru'),
      reportUrl: 'https://erythro.ai/audit/report/9?k=abc',
      kind: 'paid_dev',
    })
    expect(mail.html).toContain('href="https://erythro.ai/ru/services/development"')
    expect(mail.html).toContain('href="https://erythro.ai/ru/services/ai-automation"')
    expect(mail.html).toContain('href="https://erythro.ai/ru"')
    expect(mail.html).not.toContain('href="https://erythro.ai"')
    expect(mail.text).toContain('https://erythro.ai/ru/services/development')
    const unsub = new URL(mail.unsubscribeUrl)
    expect(unsub.origin + unsub.pathname).toBe('https://erythro.ai/unsubscribe')
    expect(unsub.searchParams.get('lang')).toBe('ru')
    expect(unsub.searchParams.get('t')).toBeTruthy()
    expect(mail.text).toContain('https://erythro.ai/audit/report/9?k=abc')
  })

  it('EN email: logo keeps the bare domain, page links carry ?lang=en', () => {
    setFlag('ru,he')
    const mail = buildProOfferEmail({
      email: 'ada@example.com',
      locale: 'en',
      checkoutUrl: siteUrlInLocale(SITE, '/services/development', 'en'),
      kind: 'paid_dev',
    })
    expect(mail.html).toContain('href="https://erythro.ai"')
    expect(mail.html).toContain('https://erythro.ai/services/development?lang=en')
  })
})

describe('client acknowledgement signature', () => {
  it('flag on: URL line is the home page in the reply language', () => {
    setFlag('ru,he')
    const ru = buildClientAckEmail({ name: 'Ada', locale: 'ru' })
    expect(ru.text).toContain('URL: https://erythro.ai/ru')
    expect(ru.html).toContain('<a href="https://erythro.ai/ru"')
    const he = buildClientAckEmail({ name: 'Ada', locale: 'he' })
    expect(he.text).toContain('URL: https://erythro.ai/he')
    const en = buildClientAckEmail({ name: 'Ada', locale: 'en' })
    expect(en.text).toMatch(/URL: https:\/\/erythro\.ai$/m)
  })

  it('flag off: the bare domain for every language (as before)', () => {
    setFlag(undefined)
    const ru = buildClientAckEmail({ name: 'Ada', locale: 'ru' })
    expect(ru.text).toMatch(/URL: https:\/\/erythro\.ai$/m)
    expect(ru.html).toContain('<a href="https://erythro.ai"')
  })
})
