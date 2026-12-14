import { describe, expect, it } from 'vitest'
import { sanitizeLeadAttribution } from '@/lib/leadAttribution'

describe('sanitizeLeadAttribution', () => {
  it('keeps known keys, lowercases the source, drops the rest', () => {
    expect(
      sanitizeLeadAttribution({
        utmSource: 'LinkedIn',
        utmCampaign: ' audit_il_en ',
        utmContent: '<b>geo_v1</b>',
        utmTerm: 42,
        utmId: 'x'.repeat(300),
        referrer: 'www.LinkedIn.com',
        ip: '1.1.1.1',
        source: 'order',
      }),
    ).toEqual({
      utmSource: 'linkedin',
      utmCampaign: 'audit_il_en',
      utmContent: 'geo_v1',
      utmId: 'x'.repeat(100),
      referrer: 'www.linkedin.com',
    })
  })

  it('returns an empty object for junk', () => {
    for (const raw of [undefined, null, 'x', [], { referrer: 'https://a.b/c?d' }]) {
      expect(sanitizeLeadAttribution(raw)).toEqual({})
    }
  })
})
