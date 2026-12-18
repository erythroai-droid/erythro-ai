import { NextRequest, NextResponse } from 'next/server'
import { reconcileRequestAuthorized } from '@/lib/agentAuth'
import { runStartReplies } from '@/lib/startReply'

export const runtime = 'nodejs'
// The «before» PageSpeed median (5 runs one after another) takes up to ~3.5 minutes.
export const maxDuration = 300
export const dynamic = 'force-dynamic'

/**
 * Every 3 minutes (vercel.json): client replies to the follow-up letters → «start» → «before» measurement,
 * agreement draft in team@ Drafts and a note to the team (docs/architecture/audit-nurture-funnel.md §16).
 * Auth: Vercel Cron Bearer CRON_SECRET or the `/api/audit/reconcile` headers.
 */
export async function GET(request: NextRequest) {
  if (!reconcileRequestAuthorized(request.headers)) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const result = await runStartReplies()
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[api/cron/start-reply] failed:', err)
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
