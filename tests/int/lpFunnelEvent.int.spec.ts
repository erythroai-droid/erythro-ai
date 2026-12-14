import { describe, expect, it } from 'vitest'
import { deviceFromUserAgent, isBotUserAgent, isLpFunnelOrigin, parseLpFunnelEvent } from '@/lib/lpFunnelEvent'

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]'
const ctx = { host: 'ai-audit-en.erythro.ai', userAgent: CHROME, country: 'IL', allowDevHosts: false }

const body = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    e: 'lp_view',
    v: 'a1b2c3d4e5f6g7h8',
    path: '/',
    ref: 'www.linkedin.com',
    utm: { source: 'linkedin', medium: 'paid-social', campaign: 'audit_il_en', content: 'slow_site_v1' },
    d: { lang: 'en' },
    ...over,
  })

describe('parseLpFunnelEvent', () => {
  it('keeps a valid landing event with campaign tags', () => {
    const row = parseLpFunnelEvent(body(), ctx)
    expect(row).toMatchObject({
      event: 'lp_view',
      visit: 'a1b2c3d4e5f6g7h8',
      host: 'ai-audit-en.erythro.ai',
      utmCampaign: 'audit_il_en',
      utmContent: 'slow_site_v1',
      referrer: 'www.linkedin.com',
      country: 'IL',
      device: 'desktop',
      data: { lang: 'en' },
    })
  })

  it('keeps the cookie banner choice', () => {
    const row = parseLpFunnelEvent(body({ e: 'cookie_banner', d: { action: 'declined' } }), ctx)
    expect(row).toMatchObject({ event: 'cookie_banner', data: { action: 'declined' } })
  })

  it('rejects unknown events, bad visit codes, foreign hosts and junk', () => {
    expect(parseLpFunnelEvent(body({ e: 'purchase' }), ctx)).toBeNull()
    expect(parseLpFunnelEvent(body({ v: 'short' }), ctx)).toBeNull()
    expect(parseLpFunnelEvent(body({ v: 'UPPER_CASE_123' }), ctx)).toBeNull()
    expect(parseLpFunnelEvent(body(), { ...ctx, host: 'evil.example.com' })).toBeNull()
    expect(parseLpFunnelEvent('not json', ctx)).toBeNull()
    expect(parseLpFunnelEvent('[]', ctx)).toBeNull()
    expect(parseLpFunnelEvent('x'.repeat(5000), ctx)).toBeNull()
  })

  it('drops unknown detail keys, trims long values and strips the query from the path', () => {
    const row = parseLpFunnelEvent(
      body({ path: '/lp/audit/leak/ru?email=a@b.c', d: { step: 'details', email: 'a@b.c', label: 'x'.repeat(200), sec: 12.3456 } }),
      { ...ctx, host: 'ai-audit-ru.erythro.ai' },
    )
    expect(row?.path).toBe('/lp/audit/leak/ru')
    expect(row?.data).toEqual({ step: 'details', label: 'x'.repeat(80), sec: 12.35 })
  })

  it('ignores a referrer that is not a bare host and a malformed country', () => {
    const row = parseLpFunnelEvent(body({ ref: 'https://x.com/path?q=1' }), { ...ctx, country: 'Israel' })
    expect(row?.referrer).toBeNull()
    expect(row?.country).toBeNull()
  })
})

describe('isLpFunnelOrigin', () => {
  it('accepts the three landing hosts and the internal path on the main host', () => {
    expect(isLpFunnelOrigin('ai-audit-he.erythro.ai', '/', false)).toBe(true)
    expect(isLpFunnelOrigin('erythro.ai', '/lp/audit/leak/en', false)).toBe(true)
    expect(isLpFunnelOrigin('erythro.ai', '/audit', false)).toBe(false)
    expect(isLpFunnelOrigin('audit-en.erythro.ai', '/', false)).toBe(false)
  })

  it('accepts localhost only in dev', () => {
    expect(isLpFunnelOrigin('localhost:3000', '/lp/audit/leak/en', false)).toBe(false)
    expect(isLpFunnelOrigin('localhost:3000', '/lp/audit/leak/en', true)).toBe(true)
  })
})

describe('user agent helpers', () => {
  it('flags crawlers and empty agents, keeps the LinkedIn in-app browser', () => {
    expect(isBotUserAgent('LinkedInBot/1.0 (compatible; Mozilla/5.0)')).toBe(true)
    expect(isBotUserAgent('facebookexternalhit/1.1')).toBe(true)
    expect(isBotUserAgent('')).toBe(true)
    expect(isBotUserAgent(IPHONE)).toBe(false)
    expect(isBotUserAgent(CHROME)).toBe(false)
  })

  it('maps devices', () => {
    expect(deviceFromUserAgent(IPHONE)).toBe('mobile')
    expect(deviceFromUserAgent(CHROME)).toBe('desktop')
    expect(deviceFromUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('tablet')
  })
})
