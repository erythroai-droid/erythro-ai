import { NextRequest, NextResponse } from 'next/server'
import { handleNurtureClick } from '@/lib/auditNurture'
import { nurtureWhatsAppUrl } from '@/lib/auditNurtureCopy'
import { isLikelyScannerClick, verifyMailClickToken } from '@/lib/mailClickTrack'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Tracked link of the free audit follow-up series («review in WhatsApp»).
 * Always redirects (a failed write must never strand the client); a real click stops the
 * series and alerts team@ (auditNurture.handleNurtureClick).
 */
export async function GET(request: NextRequest) {
  const parsed = verifyMailClickToken(request.nextUrl.searchParams.get('t'))
  const fallback = nurtureWhatsAppUrl('en', '', '')
  if (!parsed) {
    return NextResponse.redirect(fallback, { status: 302 })
  }
  const userAgent = request.headers.get('user-agent')
  let target = fallback
  try {
    target = await handleNurtureClick({
      submissionId: parsed.submissionId,
      step: parsed.step,
      userAgent,
      isScanner: (sentAtMs) => isLikelyScannerClick({ userAgent, sentAtMs }),
    })
  } catch (err) {
    console.error('[api/mail/go]', err instanceof Error ? err.message.slice(0, 200) : err)
  }
  return NextResponse.redirect(target, {
    status: 302,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  })
}
