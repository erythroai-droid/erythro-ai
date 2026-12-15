import { describe, expect, it } from 'vitest'
import {
  buildNurtureLetter,
  computeFinalLetterDueAt,
  nurtureLetterPlainBody,
  type NurtureLetterInput,
} from '@/lib/auditNurtureCopy'
import { applyLeadStatusChange, finalLetterJustScheduled, leadStatusStopsSeries } from '@/lib/leadStatus'

const NOW = Date.UTC(2026, 11, 15, 12, 0) // Tue 15 Dec 2026, 14:00 Israel

describe('applyLeadStatusChange', () => {
  it('«offer sent» schedules letter 5 seven days later and stops a running series', () => {
    const out = applyLeadStatusChange(
      { leadStatus: 'offer_sent', nurtureStopReason: null },
      { id: 290, leadStatus: 'new', nurtureStep: 1, nurtureStopReason: null },
      NOW,
    )
    expect(out.leadStatusAt).toBe(new Date(NOW).toISOString())
    const due = Date.parse(String(out.finalLetterDueAt))
    expect(due).toBeGreaterThanOrEqual(NOW + 7 * 24 * 3600_000 - 6 * 3600_000)
    expect(due).toBeLessThan(NOW + 9 * 24 * 3600_000)
    expect(out.nurtureStopReason).toBe('manual')
    expect(out.nurtureNextAt).toBeNull()
  })

  it('does not plan letter 5 twice', () => {
    const out = applyLeadStatusChange(
      { leadStatus: 'offer_sent' },
      { id: 1, leadStatus: 'replied', nurtureStep: 5, finalLetterAt: '2026-12-10T08:00:00.000Z' },
      NOW,
    )
    expect(out.finalLetterDueAt).toBeNull()
  })

  it('any other status cancels a planned letter 5', () => {
    const out = applyLeadStatusChange(
      { leadStatus: 'in_dialog' },
      { id: 1, leadStatus: 'offer_sent', finalLetterDueAt: '2026-12-22T08:00:00.000Z', nurtureStopReason: 'manual' },
      NOW,
    )
    expect(out.finalLetterDueAt).toBeNull()
    expect(out.nurtureStopReason).toBeUndefined()
  })

  it('leaves data alone when the status did not change or is absent', () => {
    const same = { leadStatus: 'offer_sent', finalLetterDueAt: 'x' }
    expect(applyLeadStatusChange(same, { leadStatus: 'offer_sent' }, NOW)).toBe(same)
    const partial = { auditStatus: 'report_sent' }
    expect(applyLeadStatusChange(partial, { leadStatus: 'new' }, NOW)).toBe(partial)
  })

  it('«new» never stops the series', () => {
    expect(leadStatusStopsSeries('new')).toBe(false)
    expect(leadStatusStopsSeries(null)).toBe(false)
    expect(leadStatusStopsSeries('lost')).toBe(true)
  })
})

describe('finalLetterJustScheduled', () => {
  it('fires once, when «offer sent» got a due date', () => {
    expect(finalLetterJustScheduled({ leadStatus: 'offer_sent', finalLetterDueAt: 'x' }, { leadStatus: 'replied' })).toBe(true)
    expect(
      finalLetterJustScheduled({ leadStatus: 'offer_sent', finalLetterDueAt: 'x' }, { leadStatus: 'offer_sent', finalLetterDueAt: 'x' }),
    ).toBe(false)
    expect(finalLetterJustScheduled({ leadStatus: 'offer_sent', finalLetterDueAt: null }, { leadStatus: 'replied' })).toBe(false)
  })
})

describe('computeFinalLetterDueAt', () => {
  it('lands in the 09:00–10:59 Israel window, never on Saturday', () => {
    for (let d = 0; d < 7; d++) {
      const start = NOW + d * 24 * 3600_000
      const due = computeFinalLetterDueAt({ statusAtMs: start, seed: 290, nowMs: start })
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jerusalem',
        hour: '2-digit',
        weekday: 'short',
        hourCycle: 'h23',
      }).formatToParts(new Date(due))
      const hour = Number(parts.find((p) => p.type === 'hour')?.value)
      const weekday = parts.find((p) => p.type === 'weekday')?.value
      expect(hour === 9 || hour === 10).toBe(true)
      expect(weekday).not.toBe('Sat')
      expect(due).toBeGreaterThan(start + 6 * 24 * 3600_000)
    }
  })
})

describe('letter 5 variants', () => {
  const base: NurtureLetterInput = {
    step: 5,
    locale: 'ru',
    orderId: 'AUD-1',
    audit: { site: 'example.co.il', score: 71, pillars: null, mobilePerf: null, lcp: null },
    links: {
      wa: 'https://erythro.ai/api/mail/go?t=x',
      report: null,
      unsubscribe: 'https://erythro.ai/unsubscribe',
      pro: null,
      proExpiresAtMs: null,
      caseUrl: (slug) => `https://erythro.ai/portfolio/${slug}`,
      pixel: null,
    },
  }

  it('series variant keeps «we never talked»; after-talk says the offer stands', () => {
    expect(buildNurtureLetter(base).text).toContain('так и не пообщались')
    const after = buildNurtureLetter({ ...base, variant: 'after_talk' }).text
    expect(after).toContain('предложение остаётся в силе')
    expect(after).not.toContain('так и не пообщались')
  })

  it('partner paragraph only for partners, in every language', () => {
    expect(buildNurtureLetter(base).text).not.toContain('партнёрство')
    expect(buildNurtureLetter({ ...base, partner: true }).text).toContain('под вашим брендом')
    expect(buildNurtureLetter({ ...base, locale: 'en', partner: true }).text).toContain('under your brand')
    expect(buildNurtureLetter({ ...base, locale: 'he', partner: true }).text).toContain('תחת המותג שלכם')
  })

  it('WhatsApp version has no email links', () => {
    const wa = buildNurtureLetter({ ...base, variant: 'after_talk', channel: 'whatsapp', partner: true })
    const body = nurtureLetterPlainBody(wa)
    expect(body).toContain('просто напишите здесь')
    expect(body).not.toContain('api/mail/go')
    expect(body).not.toContain('unsubscribe')
  })

  it('no letter of the series proposes a call', () => {
    for (const locale of ['ru', 'en', 'he'] as const) {
      for (const step of [1, 2, 3, 4, 5] as const) {
        const text = buildNurtureLetter({ ...base, locale, step }).text
        expect(text).not.toMatch(/созвон|15 минут|short call|15-minute|15 minutes|שיחה קצרה|15 דקות/)
      }
    }
  })
})
