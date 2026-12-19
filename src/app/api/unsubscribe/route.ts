import { after, NextRequest, NextResponse } from 'next/server'
import { stopNurtureForEmail } from '@/lib/auditNurture'
import {
  recordMailUnsubscribe,
  verifyMailUnsubscribeToken,
} from '@/lib/mailUnsubscribe'
import { notifyTeamUnsubscribed } from '@/lib/unsubscribeNotice'

export const runtime = 'nodejs'

/**
 * Confirm commercial mail opt-out (team@ Pro / KP / audit follow-up series).
 * - JSON `{ t, source }` from the /unsubscribe page (footer link → confirm button).
 * - RFC 8058 one-click: mail client POSTs `List-Unsubscribe=One-Click` (form body) to
 *   `/api/unsubscribe?t=…&source=…` from the `List-Unsubscribe` header.
 */
export async function POST(request: NextRequest) {
  const query = request.nextUrl.searchParams
  const contentType = request.headers.get('content-type') || ''
  let body: Record<string, unknown> = {}
  if (contentType.includes('application/json')) {
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 })
    }
  } else if (!query.get('t')) {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 })
  }

  const token = String(body.t || body.token || query.get('t') || '').trim()
  const email = verifyMailUnsubscribeToken(token)
  if (!email) {
    return NextResponse.json({ code: 'invalid_token' }, { status: 400 })
  }

  try {
    const source = String(body.source || query.get('source') || 'pro_offer').slice(0, 64)
    const result = await recordMailUnsubscribe({ email, source })
    try {
      await stopNurtureForEmail(email, 'unsubscribed')
    } catch (err) {
      // The sender re-checks mail_unsubscribes before every letter anyway.
      console.warn('[api/unsubscribe] nurture stop failed', err instanceof Error ? err.message : err)
    }
    if (!result.already) after(() => notifyTeamUnsubscribed({ email, source }))
    return NextResponse.json({
      ok: true,
      email: result.email,
      already: result.already,
    })
  } catch (err) {
    console.error('[api/unsubscribe]', err instanceof Error ? err.message : err)
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
