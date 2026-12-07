import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  readCampaignConfigParams,
  readLeadAttribution,
  trackAdsPurchase,
  trackContactLead,
  trackFreeAuditLead,
  trackOrderLead,
} from '@/lib/adsConversion'
import { setConsentValue } from '@/lib/privacyConsent'
import { needsEagerAdAnalytics } from '@/lib/analyticsEager'
import { shouldSkipSplashSurface } from '@/lib/splash'

describe('adsConversion (Google Ads + GA4 Key Events + Meta Pixel)', () => {
  const gtagCalls: unknown[][] = []
  const fbqCalls: unknown[][] = []

  beforeEach(() => {
    gtagCalls.length = 0
    fbqCalls.length = 0
    window.localStorage.clear()
    document.cookie = 'cookie_consent=accepted; path=/'
    window.__ERYTHRO_GA_CONFIGURED__ = false
    window.__ERYTHRO_META_PAGEVIEW_SENT__ = false
    window.__ERYTHRO_INITIAL_UTM__ = undefined
    window.history.replaceState({}, '', '/')
    window.gtag = vi.fn((...args: unknown[]) => {
      gtagCalls.push(args)
    })
    window.fbq = vi.fn((...args: unknown[]) => {
      fbqCalls.push(args)
    })
  })

  it('fires consent update, GA4 config, Ads conversion, GA4 qualify_lead, and Meta Lead on free audit', () => {
    trackFreeAuditLead('42')

    expect(gtagCalls).toContainEqual([
      'consent',
      'update',
      expect.objectContaining({
        ad_storage: 'granted',
        analytics_storage: 'granted',
      }),
    ])
    expect(gtagCalls).toContainEqual([
      'config',
      'G-F3BTVWGDRS',
      expect.objectContaining({ send_page_view: true }),
    ])
    expect(gtagCalls).toContainEqual([
      'event',
      'conversion',
      expect.objectContaining({
        send_to: 'AW-18453652197/L4VgCMWPhZ4dEOXFsd9E',
        transaction_id: '42',
      }),
    ])
    expect(gtagCalls).toContainEqual([
      'event',
      'qualify_lead',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: '42',
        lead_source: 'audit',
        plan_slug: 'audit-free',
      }),
    ])
    expect(fbqCalls).toContainEqual(['track', 'PageView'])
    expect(fbqCalls).toContainEqual([
      'track',
      'Lead',
      { content_name: 'free_audit' },
      { eventID: '42' },
    ])

    // Duplicate call with same id must not re-fire conversion events
    const countAfterFirst = gtagCalls.filter((c) => c[0] === 'event').length
    trackFreeAuditLead('42')
    const countAfterSecond = gtagCalls.filter((c) => c[0] === 'event').length
    expect(countAfterSecond).toBe(countAfterFirst)
  })

  it('keeps an explicit Decline: no consent update and no conversions from any form or payment', () => {
    document.cookie = 'cookie_consent=declined; path=/'

    trackFreeAuditLead('43')
    trackOrderLead('44', 'free-start')
    trackContactLead('45')
    trackAdsPurchase('46', 390)

    expect(gtagCalls).toEqual([])
    expect(fbqCalls).toEqual([])
    expect(document.cookie).toContain('cookie_consent=declined')
  })

  it('treats no banner choice as no consent: sends only if Accept comes later on the page', () => {
    document.cookie = 'cookie_consent=; path=/; max-age=0'

    trackFreeAuditLead('47')
    expect(gtagCalls).toEqual([])
    expect(fbqCalls).toEqual([])
    expect(document.cookie).not.toContain('cookie_consent')

    setConsentValue('accepted')
    expect(gtagCalls).toContainEqual(['event', 'qualify_lead', expect.objectContaining({ transaction_id: '47' })])
    expect(fbqCalls).toContainEqual(['track', 'Lead', { content_name: 'free_audit' }, { eventID: '47' }])
  })

  it('drops waiting conversions when Decline comes later', () => {
    document.cookie = 'cookie_consent=; path=/; max-age=0'

    trackContactLead('48')
    setConsentValue('declined')
    setConsentValue('accepted')

    expect(gtagCalls).toEqual([])
    expect(fbqCalls).toEqual([])
  })

  it('reads the lead traffic source from the URL without consent', () => {
    document.cookie = 'cookie_consent=declined; path=/'
    window.history.replaceState(
      {},
      '',
      '/?utm_source=LinkedIn&utm_medium=paid-social&utm_campaign=audit_il_en&utm_content=geo_v1&utm_id=915871644',
    )

    expect(readLeadAttribution()).toMatchObject({
      utmSource: 'LinkedIn',
      utmMedium: 'paid-social',
      utmCampaign: 'audit_il_en',
      utmContent: 'geo_v1',
      utmId: '915871644',
    })
  })

  it('propagates initial landing UTM params into GA4 config and qualify_lead to prevent (not set)', () => {
    window.__ERYTHRO_INITIAL_UTM__ = {
      campaign_name: 'google_search_he',
      campaign_source: 'google',
      campaign_medium: 'cpc',
    }

    expect(readCampaignConfigParams()).toEqual({
      campaign_name: 'google_search_he',
      campaign_source: 'google',
      campaign_medium: 'cpc',
    })

    trackFreeAuditLead('88')

    expect(gtagCalls).toContainEqual([
      'config',
      'G-F3BTVWGDRS',
      expect.objectContaining({
        campaign_name: 'google_search_he',
        campaign_source: 'google',
        campaign_medium: 'cpc',
      }),
    ])
    expect(gtagCalls).toContainEqual([
      'event',
      'qualify_lead',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: '88',
        campaign_name: 'google_search_he',
        campaign_source: 'google',
        campaign_medium: 'cpc',
      }),
    ])
  })

  it('auto-populates fb / paid when fbclid is present without explicit utm_source', () => {
    window.history.replaceState({}, '', '/?fbclid=IwZXh0bgNhZW0CMTEAcGRv')

    expect(readCampaignConfigParams()).toEqual({
      campaign_source: 'fb',
      campaign_medium: 'paid',
    })
  })

  it('skips SplashScreen on /audit, /order/*, audit LP hosts, paid ads; organic inner only on mobile', () => {
    expect(shouldSkipSplashSurface('/audit')).toBe(true)
    expect(shouldSkipSplashSurface('/order/free-start')).toBe(true)
    expect(shouldSkipSplashSurface('/lp/audit/he')).toBe(true)
    // jsdom has no mobile MQ → desktop: organic inner keeps short brand splash.
    expect(shouldSkipSplashSurface('/portfolio')).toBe(false)
    expect(shouldSkipSplashSurface('/services/ai-automation', '')).toBe(false)
    expect(shouldSkipSplashSurface('/', '', 'audit-he.erythro.ai')).toBe(true)
    expect(shouldSkipSplashSurface('/', '?fbclid=IwZXh0bg', 'erythro.ai')).toBe(true)
    expect(shouldSkipSplashSurface('/portfolio/rosso-garage', '?fbclid=IwZXh0bg', 'erythro.ai')).toBe(
      true,
    )
    expect(shouldSkipSplashSurface('/', '?gclid=CjwKCAjw', 'erythro.ai')).toBe(true)
    // Home organic: keep splash. Explicit empty search must not fall back (PIT-126).
    expect(shouldSkipSplashSurface('/', '', 'erythro.ai')).toBe(false)
  })

  it('loads ad tags eagerly on paid/LP/audit/order; defers on organic marketing pages', () => {
    expect(needsEagerAdAnalytics('/audit', '', 'erythro.ai')).toBe(true)
    expect(needsEagerAdAnalytics('/order/free-start', '', 'erythro.ai')).toBe(true)
    expect(needsEagerAdAnalytics('/lp/audit/he', '', 'erythro.ai')).toBe(true)
    expect(needsEagerAdAnalytics('/', '', 'audit-he.erythro.ai')).toBe(true)
    expect(needsEagerAdAnalytics('/', '?gclid=CjwKCAjw', 'erythro.ai')).toBe(true)
    expect(needsEagerAdAnalytics('/', '?fbclid=IwZXh0bg', 'erythro.ai')).toBe(true)
    expect(needsEagerAdAnalytics('/portfolio', '?utm_source=fb', 'erythro.ai')).toBe(true)
    // Organic marketing: defer gtag/Meta until consent or conversion.
    expect(needsEagerAdAnalytics('/', '', 'erythro.ai')).toBe(false)
    expect(needsEagerAdAnalytics('/portfolio', '', 'erythro.ai')).toBe(false)
    expect(needsEagerAdAnalytics('/services/ai-automation', '', 'erythro.ai')).toBe(false)
    expect(needsEagerAdAnalytics('/contacts', '', 'erythro.ai')).toBe(false)
  })

  it('fires qualify_lead and close_convert_lead for non-audit order packages', () => {
    trackOrderLead('101', 'free-start')

    expect(gtagCalls).toContainEqual([
      'event',
      'qualify_lead',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: '101',
        lead_source: 'order',
        plan_slug: 'free-start',
      }),
    ])
    expect(gtagCalls).toContainEqual([
      'event',
      'close_convert_lead',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: '101',
        lead_source: 'order',
        plan_slug: 'free-start',
      }),
    ])
  })

  it('fires qualify_lead for contact form / modal leads', () => {
    trackContactLead('CNT-77', 'contact')

    expect(gtagCalls).toContainEqual([
      'event',
      'qualify_lead',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: 'CNT-77',
        lead_source: 'contact',
      }),
    ])
  })

  it('fires Ads purchase + GA4 purchase and close_convert_lead on paid return', () => {
    trackAdsPurchase('555', 390)

    expect(gtagCalls).toContainEqual([
      'event',
      'conversion',
      expect.objectContaining({
        send_to: 'AW-18453652197/-mcPCMys6Z0dEOXFsd9E',
        transaction_id: '555',
        value: 390,
        currency: 'ILS',
      }),
    ])
    expect(gtagCalls).toContainEqual([
      'event',
      'purchase',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: '555',
        value: 390,
        currency: 'ILS',
      }),
    ])
    expect(gtagCalls).toContainEqual([
      'event',
      'close_convert_lead',
      expect.objectContaining({
        send_to: 'G-F3BTVWGDRS',
        transaction_id: '555',
        value: 390,
        currency: 'ILS',
      }),
    ])
  })
})
