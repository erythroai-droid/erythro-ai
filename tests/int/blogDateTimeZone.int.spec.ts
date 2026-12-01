/**
 * PIT-188: blog dates must not depend on the runtime time zone — Vercel renders in UTC, readers
 * hydrate in their own zone; a different day in the text = React #418.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { formatBlogDate } from '@/lib/blogPosts'
import { SITE_TIME_ZONE } from '@/lib/siteTimeZone'

const prevTz = process.env.TZ
afterEach(() => {
  if (prevTz === undefined) delete process.env.TZ
  else process.env.TZ = prevTz
})

// 23:38 UTC on 30 Nov = 01:38 on 1 Dec in Israel (the post that triggered PIT-188).
const NEAR_MIDNIGHT = '2026-11-30T23:38:21.000Z'

describe('formatBlogDate (PIT-188)', () => {
  it('prints the day in the site time zone', () => {
    expect(SITE_TIME_ZONE).toBe('Asia/Jerusalem')
    expect(formatBlogDate(NEAR_MIDNIGHT, 'en')).toBe('December 1, 2026')
    expect(formatBlogDate(NEAR_MIDNIGHT, 'ru')).toBe('1 декабря 2026 г.')
  })

  it('is the same in every runtime time zone (server UTC vs browsers)', () => {
    const out = new Set<string>()
    for (const tz of ['UTC', 'Asia/Jerusalem', 'America/Los_Angeles', 'Asia/Tokyo']) {
      process.env.TZ = tz
      out.add(['en', 'ru', 'he'].map((l) => formatBlogDate(NEAR_MIDNIGHT, l)).join(' | '))
    }
    expect(out.size).toBe(1)
  })

  it('empty / invalid input → empty string', () => {
    expect(formatBlogDate(null, 'en')).toBe('')
    expect(formatBlogDate('not a date', 'ru')).toBe('')
  })
})
