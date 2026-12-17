import { NextRequest, NextResponse } from 'next/server'
import { consumeContactRateLimit, getRequestIp } from '@/lib/contactRateLimit'
import { parseAuditReportId } from '@/lib/auditReport'
import { parseReportAccessToken, reportAccessTokenMatches } from '@/lib/auditReportAccess'
import { findAuditSubmission } from '@/lib/auditReportLoad'
import { handleReportWhatsAppClick } from '@/lib/auditNurture'
import { isBotUserAgent } from '@/lib/lpFunnelEvent'

export const runtime = 'nodejs'

/**
 * WhatsApp click on the landing report screen (beacon from `leakLpAnalytics.ts`).
 * Body: `{"id": 123, "k": "<report access key>"}` — the same key the screen uses to load the report,
 * so nobody can stop someone else's series. Always 204: the client never waits for this.
 */
export async function POST(request: NextRequest) {
  const ip = getRequestIp(request)
  const limited = consumeContactRateLimit(`report-wa:${ip}`, Date.now(), undefined, {
    limit: 20,
    windowMs: 10 * 60_000,
  })
  if (!limited.ok) return new NextResponse(null, { status: 429 })
  if (isBotUserAgent(request.headers.get('user-agent') || '')) return new NextResponse(null, { status: 204 })

  let body: { id?: unknown; k?: unknown } = {}
  try {
    body = JSON.parse(await request.text()) as typeof body
  } catch {
    return new NextResponse(null, { status: 400 })
  }
  const id = parseAuditReportId(String(body.id ?? ''))
  const key = parseReportAccessToken(typeof body.k === 'string' ? body.k : null)
  if (!id || !key) return new NextResponse(null, { status: 400 })

  try {
    const doc = await findAuditSubmission(id)
    if (!doc || !reportAccessTokenMatches(doc.reportAccessToken, key)) {
      return new NextResponse(null, { status: 204 })
    }
    const result = await handleReportWhatsAppClick(id)
    if (result !== 'ignored') console.info('[report-wa-click]', id, result)
  } catch (err) {
    console.error('[report-wa-click] failed:', err instanceof Error ? err.message : String(err))
  }
  return new NextResponse(null, { status: 204 })
}
