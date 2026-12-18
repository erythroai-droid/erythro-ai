/**
 * Lead status of a free audit (admin sidebar «Lead status»), set by hand or by the series.
 * Pure module: used by the collection hook and by `auditNurture.ts`.
 * Design: docs/architecture/audit-nurture-funnel.md §11.
 *
 *   new ─(reply / click)→ replied ─(we answered: set by hand)→ offer_sent
 *   offer_sent ─(7 days of silence)→ final letter (gift) → silent
 *   offer_sent ─(client writes again)→ in_dialog (final letter cancelled)
 *   new / replied / offer_sent / in_dialog ─(«start» by email, or by hand after WhatsApp)→ start
 *     (the «before» measurement and the agreement draft follow, §16)
 *   any ─(by hand)→ in_dialog / client / lost;  unsubscribe → do_not_contact
 */
import { computeFinalLetterDueAt } from '@/lib/auditNurtureCopy'

export const LEAD_STATUSES = [
  'new',
  'replied',
  'start',
  'offer_sent',
  'in_dialog',
  'silent',
  'client',
  'lost',
  'do_not_contact',
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const LEAD_STATUS_OPTIONS: Array<{ label: string; value: LeadStatus }> = [
  { label: 'New — follow-up series running', value: 'new' },
  { label: 'Replied — answer them', value: 'replied' },
  { label: 'Said «start» — agreement draft in team@ Drafts', value: 'start' },
  { label: 'Offer sent — waiting (final letter after 7 silent days)', value: 'offer_sent' },
  { label: 'In dialogue — no auto emails', value: 'in_dialog' },
  { label: 'Silent — final letter sent', value: 'silent' },
  { label: 'Client', value: 'client' },
  { label: 'Declined', value: 'lost' },
  { label: 'No emails (opted out)', value: 'do_not_contact' },
]

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && (LEAD_STATUSES as readonly string[]).includes(value)
}

/** Any status but «new» means the team (or the client) took over: the automatic series stops. */
export function leadStatusStopsSeries(status: LeadStatus | null | undefined): boolean {
  return status != null && status !== 'new'
}

type Doc = Record<string, unknown> | undefined | null

function present(value: unknown): boolean {
  return value != null && value !== ''
}

/**
 * Collection `beforeChange`: a status picked by hand in the admin.
 * - stamps `leadStatusAt`;
 * - «offer sent» schedules the final letter (7 days, 09:00–10:59 Israel, not Saturday),
 *   unless the final letter already went out; any other status cancels it;
 * - any status but «new» stops a running series («Stopped by team»).
 * Only acts when `leadStatus` is in `data` and differs from the stored one.
 */
export function applyLeadStatusChange<T extends Record<string, unknown>>(
  data: T,
  originalDoc: Doc,
  nowMs: number = Date.now(),
): T & Record<string, unknown> {
  if (!data || !('leadStatus' in data)) return data
  const next = isLeadStatus(data.leadStatus) ? data.leadStatus : null
  const prev = isLeadStatus(originalDoc?.leadStatus) ? originalDoc?.leadStatus : null
  if (next === prev) return data

  const nowIso = new Date(nowMs).toISOString()
  const out: Record<string, unknown> = { ...data, leadStatusAt: next ? nowIso : null }

  // `finalLetterAt` is stamped by every final letter (series end and «after talk»). The step check is
  // only for the old 5-letter series; it must not be lowered to 3: stopped old series keep old steps.
  const finalAlreadySent =
    present(originalDoc?.finalLetterAt) || Number(originalDoc?.nurtureStep ?? 0) >= 5
  if (next === 'offer_sent' && !finalAlreadySent) {
    const seed = Number(originalDoc?.id ?? 0)
    out.finalLetterDueAt = new Date(
      computeFinalLetterDueAt({ statusAtMs: nowMs, seed: Number.isFinite(seed) ? seed : 0, nowMs }),
    ).toISOString()
  } else {
    out.finalLetterDueAt = null
  }

  const seriesRunning =
    originalDoc?.nurtureStep != null &&
    !present(originalDoc?.nurtureStopReason) &&
    !present(data.nurtureStopReason)
  // «Start» set by hand (the client said it in WhatsApp): the draft is prepared as for an email reply.
  if (next === 'start' && !present(originalDoc?.startSaidAt)) {
    out.startSaidAt = nowIso
    out.startSource = 'manual'
  }

  if (leadStatusStopsSeries(next) && seriesRunning) {
    out.nurtureStopReason = 'manual'
    out.nurtureStoppedAt = nowIso
    out.nurtureNextAt = null
  }
  return out as T & Record<string, unknown>
}

/**
 * Collection `afterChange`: true when this save scheduled the final letter
 * (the team gets the «make banners» task).
 */
export function finalLetterJustScheduled(doc: Doc, previousDoc: Doc): boolean {
  return (
    doc?.leadStatus === 'offer_sent' &&
    present(doc?.finalLetterDueAt) &&
    (previousDoc?.leadStatus !== 'offer_sent' || !present(previousDoc?.finalLetterDueAt))
  )
}
