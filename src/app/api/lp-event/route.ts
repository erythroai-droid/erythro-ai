import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { consumeContactRateLimit, getRequestIp } from '@/lib/contactRateLimit'
import { isBotUserAgent, parseLpFunnelEvent } from '@/lib/lpFunnelEvent'
import { LP_INTERNAL_COOKIE } from '@/lib/lpInternalDevice'

export const runtime = 'nodejs'

const RETENTION_DAYS = 365
/** Share of accepted events that also purge rows past retention (cheap, indexed by created_at). */
const PURGE_SAMPLE = 0.02

/**
 * Cookieless funnel log of the AI-audit landing (sendBeacon from src/lib/lpFunnelLog.ts).
 * Works without cookie consent: stores no IP, no cookies, only the page step and campaign tags.
 * The IP is used in memory for the rate limit only.
 */
export async function POST(request: NextRequest) {
  // Own device (marked via /api/lp-internal): not a visitor, keep it out of the log.
  if (request.cookies.has(LP_INTERNAL_COOKIE)) return new NextResponse(null, { status: 204 })

  const ip = getRequestIp(request)
  const limited = consumeContactRateLimit(`lp-event:${ip}`, Date.now(), undefined, {
    limit: 120,
    windowMs: 10 * 60_000,
  })
  if (!limited.ok) return new NextResponse(null, { status: 429 })

  const userAgent = request.headers.get('user-agent') || ''
  if (isBotUserAgent(userAgent)) return new NextResponse(null, { status: 204 })

  let raw = ''
  try {
    raw = await request.text()
  } catch {
    return new NextResponse(null, { status: 400 })
  }

  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim()
  const row = parseLpFunnelEvent(raw, {
    host,
    userAgent,
    // Behind the Cloudflare proxy Vercel geolocates the Cloudflare edge (IL visitor -> GB/DE), so its header is only a fallback.
    country: request.headers.get('cf-ipcountry') || request.headers.get('x-vercel-ip-country'),
    allowDevHosts: process.env.NODE_ENV !== 'production',
  })
  if (!row) return new NextResponse(null, { status: 400 })

  try {
    const payload = await getPayload({ config })
    await payload.create({ collection: 'lp-events', data: row, overrideAccess: true })
    if (Math.random() < PURGE_SAMPLE) {
      const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString()
      await payload.delete({
        collection: 'lp-events',
        where: { createdAt: { less_than: cutoff } },
        overrideAccess: true,
      })
    }
  } catch (err) {
    console.error('[lp-event] write failed:', err instanceof Error ? err.message : String(err))
    return new NextResponse(null, { status: 503 })
  }

  return new NextResponse(null, { status: 204 })
}
