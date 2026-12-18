/**
 * Free audit → follow-up series (3 letters / 3 days since 2026-12-18; 7 days before; 5 letters / 12 days until 2026-12-17) → free report review.
 * Design: docs/architecture/audit-nurture-funnel.md. Copy + schedule: `auditNurtureCopy.ts`.
 *
 * The site runs the series itself (no audit-agent change): the reconcile cron enrolls fresh
 * free audits in `report_sent`, then sends due letters. Every send re-checks the stop rules.
 * State lives in `contact_submissions.nurture_*`; all writes are raw SQL (PIT-113: `payload.update`
 * breaks on `html_result`), every send is claimed atomically first (PIT-123 pattern).
 */
import { getPayload, type Payload } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import config from '@payload-config'
import { ImapFlow } from 'imapflow'
import { resolveClientReportHref, withAuditReportLang } from '@/lib/auditReport'
import {
  buildProOfferCheckoutUrl,
  emailHasPaidAuditFunnelOrder,
  resolveProOfferLocale,
  sendViaTeamSmtp,
  TEAM_MAILBOX,
} from '@/lib/auditProOffer'
import {
  buildNurtureLetter,
  computeNurtureDueAt,
  isAuditNurtureEnabled,
  NURTURE_LAST_STEP,
  NURTURE_OFFERS,
  NURTURE_PRICED_OFFER_SINCE_MS,
  nurtureHasBulkMarks,
  nurtureLetterPlainBody,
  nurtureSprintOf,
  nurtureSearchFromSummary,
  nurtureTrackingFromTechnologies,
  nurtureWhatsAppUrl,
  pickNurtureOffer,
  type NurtureAuditData,
  type NurtureLocale,
  type NurtureOffer,
  type NurtureStep,
} from '@/lib/auditNurtureCopy'
import { isLeadStatus, leadStatusStopsSeries, type LeadStatus } from '@/lib/leadStatus'
import { displayDomain } from '@/lib/displayDomain'
import { siteUrlInLocale } from '@/lib/localeRoutes'
import { buildMailClickUrl } from '@/lib/mailClickTrack'
import { buildMailOpenPixelUrl, type MailOpenKind } from '@/lib/mailOpenTrack'
import {
  buildMailUnsubscribeOneClickUrl,
  buildMailUnsubscribeUrl,
  isMailUnsubscribed,
  normalizeMailEmail,
} from '@/lib/mailUnsubscribe'
import { pagespeedFromAuditSummary } from '@/lib/pagespeedSnapshot'
import { pillarsFromAuditSummary } from '@/lib/revenueLeak'
import { formatSubmissionTicketId } from '@/lib/submissionTicket'
import { serverAdminRoute } from '@/lib/adminRoute'
import {
  findNurtureBanners,
  nurtureBannerBucket,
  nurtureBannerFolder,
  type NurtureBanner,
} from '@/lib/nurtureBanners'

export type NurtureStopReason =
  | 'manual'
  | 'replied'
  | 'clicked'
  | 'ordered'
  | 'new_lead'
  | 'unsubscribed'
  | 'finished'
  | 'skipped'

/** Pro ₪390 promo inside the series: this letter opens it for `NURTURE_PRO_PROMO_MS`. */
export const NURTURE_PRO_STEP: NurtureStep = 2
export const NURTURE_PRO_PROMO_MS = 72 * 60 * 60 * 1000
/** Only audits whose report is this fresh are enrolled (no letters to old leads at rollout). */
export const NURTURE_ENROLL_MAX_AGE_HOURS = 48
export const NURTURE_LOCK_TTL_SEC = 10 * 60

export function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!raw || raw === '[SENSITIVE]' || raw.startsWith('YOUR_')) {
    return 'https://erythro.ai'
  }
  return raw.replace(/\/+$/, '')
}

export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[]
  if (result && typeof result === 'object' && 'rows' in result) {
    return ((result as { rows?: unknown[] }).rows ?? []) as T[]
  }
  return []
}

function isUsableEmail(value: string | null | undefined): value is string {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
}

function toMs(value: unknown): number | null {
  if (value == null) return null
  const ms = new Date(value as string).getTime()
  return Number.isFinite(ms) ? ms : null
}

export type NurtureRow = {
  id: number
  email: string | null
  website: string | null
  locale: string | null
  audit_language: string | null
  audit_summary: unknown
  audit_score: string | number | null
  report_access_token: string | null
  mail_opt_out: boolean | null
  nurture_step: number | null
  nurture_next_at: string | null
  nurture_started_at: string | null
  nurture_last_sent_at: string | null
  nurture_stop_reason: string | null
  pro_offer_expires_at: string | null
  phone: string | null
  report_url: string | null
  lead_status: string | null
  lead_status_at: string | null
  partner_fit: boolean | null
  final_letter_due_at: string | null
  final_letter_at: string | null
}

export async function loadRow(payload: Payload, id: number): Promise<NurtureRow | null> {
  const res = await payload.db.drizzle.execute(sql`
    select id, email, website, locale, audit_language, audit_summary, audit_score,
           report_access_token, mail_opt_out, nurture_step, nurture_next_at,
           nurture_started_at, nurture_last_sent_at, nurture_stop_reason, pro_offer_expires_at,
           phone, report_url, lead_status, lead_status_at, partner_fit, final_letter_due_at, final_letter_at
    from contact_submissions
    where id = ${id} and source = 'audit'
    limit 1
  `)
  return rowsOf<NurtureRow>(res)[0] ?? null
}

export function rowLocale(row: NurtureRow): NurtureLocale {
  const summary =
    row.audit_summary && typeof row.audit_summary === 'object'
      ? (row.audit_summary as { reportLang?: unknown; locale?: unknown })
      : null
  return resolveProOfferLocale({
    reportLang:
      typeof summary?.reportLang === 'string'
        ? summary.reportLang
        : typeof summary?.locale === 'string'
          ? summary.locale
          : null,
    auditLanguage: row.audit_language,
    locale: row.locale,
  })
}

/**
 * «Your report» link in the letters: what the client was sent — the result screen on
 * `ai-audit-*` (`report_url`, «Client view» in the admin) for landing leads, the
 * `/audit/report/[id]` status page otherwise. Never the technical HTML report.
 */
function clientReportUrl(row: NurtureRow, locale: NurtureLocale): string | null {
  const href = resolveClientReportHref(row.id, row.report_access_token, row.report_url)
  if (!href) return null
  return href.startsWith('/') ? `${resolveSiteUrl()}${withAuditReportLang(href, locale)}` : href
}

/** Priced first job in letter 1: only leads enrolled since the cutoff (older ones keep the letter without a price). */
function nurtureOfferFor(row: NurtureRow): NurtureOffer | null {
  const started = toMs(row.nurture_started_at)
  if (started == null || started < NURTURE_PRICED_OFFER_SINCE_MS) return null
  return pickNurtureOffer(auditDataOf(row))
}

/** What letter 1 offered (letter 1 sent, priced leads only) — one line for the team's «hot lead» note. */
export function offerShownTo(row: NurtureRow): string | null {
  if ((row.nurture_step ?? 0) < 1) return null
  const offer = nurtureOfferFor(row)
  if (!offer) return null
  const parts: string[] = []
  const sprint = nurtureSprintOf(auditDataOf(row).pillars)
  if (sprint) parts.push(`спринт по отчёту — ₪${sprint.priceIls}, 3–5 дней`)
  const job = NURTURE_OFFERS[offer]
  parts.push(`«${job.teamName}» — ₪${job.priceIls}, ${job.days} дн.`)
  return `В письме 1 предложено (без НДС): ${parts.join('; ')}. Оплата только после результата: замер до и после, отчёт клиенту — потом оплата. Ответ «начинаем» сайт распознаёт сам: замер «до» и черновик соглашения придут письмом «🟢». Если клиент сказал «начинаем» в WhatsApp — поставьте статус «Said «start»», будет так же.`
}

export function auditDataOf(row: NurtureRow): NurtureAuditData {
  const summary = row.audit_summary
  const score = row.audit_score == null ? null : Math.round(Number(row.audit_score))
  const pagespeed = pagespeedFromAuditSummary(summary)
  return {
    site: displayDomain(row.website || '') || (row.website || '').trim(),
    score: Number.isFinite(score) ? score : null,
    pillars: pillarsFromAuditSummary(summary),
    mobilePerf: pagespeed?.mobile?.performance ?? null,
    lcp: pagespeed?.mobile?.lcp ?? null,
    search: nurtureSearchFromSummary(summaryField(summary, 'searchVisibility')),
    tracking: nurtureTrackingFromTechnologies(summaryField(summary, 'detectedTechnologies')),
  }
}

export function summaryField(summary: unknown, key: string): unknown {
  return summary && typeof summary === 'object' ? (summary as Record<string, unknown>)[key] : undefined
}

/* ------------------------------------------------------------------ stop */

/** Lead status a stop reason moves a «new» lead to (null = keep the status). */
function leadStatusForStop(reason: NurtureStopReason): LeadStatus | null {
  switch (reason) {
    case 'replied':
    case 'clicked':
      return 'replied'
    case 'ordered':
      return 'client'
    case 'unsubscribed':
      return 'do_not_contact'
    default:
      return null
  }
}

/**
 * Stop the series for good (idempotent: the first reason wins).
 * A «new» lead also moves to the matching status (reply → «Replied», order → «Client» …).
 * Returns true when this call stopped it.
 */
export async function stopNurture(
  payload: Payload,
  id: number,
  reason: NurtureStopReason,
): Promise<boolean> {
  const status = leadStatusForStop(reason)
  const res = await payload.db.drizzle.execute(sql`
    update contact_submissions
    set nurture_stop_reason = ${reason},
        nurture_stopped_at = now(),
        nurture_next_at = null,
        nurture_lock_at = null,
        lead_status = case when ${status}::varchar is not null and coalesce(lead_status, 'new') = 'new'
                           then ${status}::varchar else lead_status end,
        lead_status_at = case when ${status}::varchar is not null and coalesce(lead_status, 'new') = 'new'
                              then now() else lead_status_at end,
        updated_at = now()
    where id = ${id} and nurture_stop_reason is null
    returning id
  `)
  return rowsOf(res).length > 0
}

/** Move a lead to another status from the server (SQL: no collection hooks run). */
async function setLeadStatus(
  payload: Payload,
  id: number,
  status: LeadStatus,
  extra: { cancelFinal?: boolean } = {},
): Promise<void> {
  await payload.db.drizzle.execute(sql`
    update contact_submissions
    set lead_status = ${status},
        lead_status_at = now(),
        final_letter_due_at = case when ${extra.cancelFinal ? 1 : 0} = 1 then null else final_letter_due_at end,
        nurture_lock_at = null,
        updated_at = now()
    where id = ${id}
  `)
}

/** Stop every running series of this mailbox (unsubscribe page / one-click). */
export async function stopNurtureForEmail(email: string, reason: NurtureStopReason): Promise<number> {
  const normalized = normalizeMailEmail(email)
  if (!normalized) return 0
  const payload = await getPayload({ config })
  const res = await payload.db.drizzle.execute(sql`
    update contact_submissions
    set nurture_stop_reason = ${reason},
        nurture_stopped_at = now(),
        nurture_next_at = null,
        updated_at = now()
    where lower(email) = ${normalized}
      and nurture_step is not null
      and nurture_stop_reason is null
    returning id
  `)
  if (reason === 'unsubscribed') {
    // No more emails at all. «Offer sent» keeps its status: the final letter then goes to the team
    // for WhatsApp instead of the client's mailbox.
    await payload.db.drizzle.execute(sql`
      update contact_submissions
      set lead_status = 'do_not_contact', lead_status_at = now(), updated_at = now()
      where lower(email) = ${normalized}
        and source = 'audit'
        and coalesce(lead_status, 'new') in ('new', 'replied')
    `)
  }
  return rowsOf(res).length
}

/** Newer inquiry (any form) from the same mailbox → this series has done its job. */
async function hasNewerSubmission(payload: Payload, id: number, email: string): Promise<boolean> {
  const res = await payload.db.drizzle.execute(sql`
    select 1 as ok from contact_submissions
    where lower(email) = ${normalizeMailEmail(email)} and id > ${id}
    limit 1
  `)
  return rowsOf(res).length > 0
}

/**
 * Did the client write to team@ after `since`? (IMAP INBOX: `FROM` + `SINCE` narrows to the
 * day, then the exact arrival time is compared — a message from earlier that day, e.g. the
 * one we answered before setting «Offer sent», does not count.)
 * Null when IMAP is unavailable — the caller then sends anyway.
 */
export async function clientRepliedSince(email: string, since: Date): Promise<boolean | null> {
  const pass = process.env.TEAM_SMTP_PASS?.trim()
  if (!pass) return null
  const port = Number(process.env.IMAP_PORT?.trim() || 993)
  const client = new ImapFlow({
    host: process.env.IMAP_HOST?.trim() || 'imap.hostinger.com',
    port: Number.isFinite(port) ? port : 993,
    secure: true,
    auth: { user: TEAM_MAILBOX, pass },
    logger: false,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
  })
  try {
    await client.connect()
    const lock = await client.getMailboxLock('INBOX')
    try {
      const found = await client.search({ from: email, since }, { uid: true })
      if (!Array.isArray(found) || found.length === 0) return false
      const sinceMs = since.getTime()
      let newer = false
      // Read the whole fetch stream (leaving it early would leave the IMAP command running).
      for await (const msg of client.fetch(found, { internalDate: true }, { uid: true })) {
        const at = msg.internalDate ? new Date(msg.internalDate).getTime() : NaN
        // Unknown arrival time: count it (better a missed letter than a letter after a reply).
        if (!Number.isFinite(at) || at > sinceMs) newer = true
      }
      return newer
    } finally {
      lock.release()
    }
  } catch (err) {
    console.warn(
      '[auditNurture] IMAP reply check failed:',
      err instanceof Error ? err.message.slice(0, 200) : err,
    )
    return null
  } finally {
    try {
      await client.logout()
    } catch {
      // connection already closed
    }
  }
}

/** «Hot lead» note to team@: the client asked for the review. Best-effort. */
export async function notifyTeamHotLead(input: {
  id: number
  email: string
  site: string
  locale: NurtureLocale
  /** `report_wa` — WhatsApp button on the landing report screen. */
  reason: 'clicked' | 'replied' | 'report_wa'
  step: number | null
  /** What letter 1 offered with prices (`offerShownTo`), «начинаем» = yes to it. */
  offer?: string | null
  /** Client's own words (reply found by the reply watcher, quote cut). */
  replyText?: string | null
  /** The reply asks for the free report review. */
  asksReview?: boolean
}): Promise<void> {
  const orderId = formatSubmissionTicketId('audit', input.id) || `#${input.id}`
  const what =
    input.reason === 'clicked'
      ? `нажал «Разбор в WhatsApp» в письме ${input.step ?? '?'} — проверьте WhatsApp`
      : input.reason === 'report_wa'
        ? 'нажал WhatsApp на экране отчёта — проверьте WhatsApp'
        : `ответил на письмо цепочки${input.asksReview ? ' и просит разбор отчёта' : ''} — ответ в INBOX team@`
  const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${input.id}`
  const label =
    input.reason === 'clicked'
      ? 'клик «разбор»'
      : input.reason === 'report_wa'
        ? 'WhatsApp с отчёта'
        : input.asksReview
          ? 'просит разбор'
          : 'ответ'
  const subject = `🔥 Горячий лид ${orderId}: ${input.site} — ${label}`
  const quote = input.replyText?.trim()
  const text = [
    `Заявка ${orderId} (${input.site}, ${input.email}, язык ${input.locale}) ${what}.`,
    ...(quote ? [`Клиент написал: «${quote.length > 600 ? `${quote.slice(0, 600)}…` : quote}»`] : []),
    'Цепочка писем остановлена. На лендинге обещан ответ до 2 часов.',
    ...(input.offer ? [input.offer] : []),
    `Админка: ${admin}`,
  ].join('\n\n')
  const html = text
    .split('\n\n')
    .map((p) => `<p style="margin:0 0 12px;font-family:Arial,sans-serif;">${p.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`)
    .join('')
  try {
    await sendViaTeamSmtp(TEAM_MAILBOX, { subject, text, html }, {
      fromName: 'Erythro.ai funnel',
      mailer: 'Erythro.ai audit nurture',
    })
  } catch (err) {
    console.error(
      '[auditNurture] hot lead notify failed id=',
      input.id,
      err instanceof Error ? err.message.slice(0, 200) : err,
    )
  }
}

/* ------------------------------------------------------------------ enroll */

/**
 * Fresh free audits with a sent report → step 0, letter 1 scheduled.
 * Opted-out / unsubscribed clients are recorded as stopped right away.
 */
export async function enrollNurtureCandidates(limit = 25): Promise<{
  scanned: number
  results: Array<{ id: number; action: string }>
}> {
  const payload = await getPayload({ config })
  const res = await payload.db.drizzle.execute(sql`
    select id, email, mail_opt_out
    from contact_submissions
    where source = 'audit'
      and lower(coalesce(plan_slug, '')) in ('', 'audit-free', 'free')
      and audit_status = 'report_sent'
      -- «site closed to the lab» reports have no scales to talk about
      and coalesce(audit_summary->>'blocked', 'false') <> 'true'
      and nurture_step is null
      and nurture_stop_reason is null
      and created_at > now() - make_interval(hours => ${NURTURE_ENROLL_MAX_AGE_HOURS})
    order by id
    limit ${limit}
  `)
  const rows = rowsOf<{ id: number; email: string | null; mail_opt_out: boolean | null }>(res)
  const results: Array<{ id: number; action: string }> = []
  const now = Date.now()

  for (const row of rows) {
    const id = Number(row.id)
    const email = row.email?.trim() || ''
    let stop: NurtureStopReason | null = null
    if (!isUsableEmail(email)) stop = 'skipped'
    else if (row.mail_opt_out || (await isMailUnsubscribed(email))) stop = 'unsubscribed'

    const due = computeNurtureDueAt({ step: 1, startMs: now, seed: id, nowMs: now })
    const enrollStatus: LeadStatus | null =
      stop === 'unsubscribed' ? 'do_not_contact' : stop ? null : 'new'
    await payload.db.drizzle.execute(sql`
      update contact_submissions
      set nurture_step = 0,
          nurture_started_at = now(),
          nurture_next_at = ${stop ? null : new Date(due).toISOString()}::timestamptz,
          nurture_stop_reason = ${stop},
          nurture_stopped_at = ${stop ? new Date(now).toISOString() : null}::timestamptz,
          lead_status = coalesce(lead_status, ${enrollStatus}::varchar),
          lead_status_at = case when lead_status is null and ${enrollStatus}::varchar is not null
                                then now() else lead_status_at end,
          updated_at = now()
      where id = ${id} and nurture_step is null
    `)
    results.push({ id, action: stop ? `nurture_${stop}` : 'nurture_enrolled' })
  }
  return { scanned: rows.length, results }
}

/* ------------------------------------------------------------------ send */

export type SendNurtureResult =
  | {
      ok: true
      status: 'sent' | 'stopped' | 'not_due' | 'already_sent' | 'disabled' | 'waiting_banners'
      step?: number
      reason?: string
    }
  | { ok: false; reason: string }

async function claimNurtureSend(payload: Payload, id: number, expectedStep: number): Promise<boolean> {
  const res = await payload.db.drizzle.execute(sql`
    update contact_submissions
    set nurture_lock_at = now()
    where id = ${id}
      and nurture_step = ${expectedStep}
      and nurture_stop_reason is null
      and (
        nurture_lock_at is null
        or nurture_lock_at < now() - make_interval(secs => ${NURTURE_LOCK_TTL_SEC})
      )
    returning id
  `)
  return rowsOf(res).length > 0
}

async function releaseNurtureClaim(payload: Payload, id: number): Promise<void> {
  try {
    await payload.db.drizzle.execute(
      sql`update contact_submissions set nurture_lock_at = null where id = ${id}`,
    )
  } catch (err) {
    console.warn('[auditNurture] lock release failed id=', id, err instanceof Error ? err.message : err)
  }
}

/**
 * Send the next letter of one series if it is due and no stop rule fires.
 * `force` (manual preview to a test lead) ignores the due time, not the stop rules.
 */
export async function trySendNurtureStep(
  submissionId: number | string,
  options: { force?: boolean } = {},
): Promise<SendNurtureResult> {
  if (!isAuditNurtureEnabled()) return { ok: true, status: 'disabled' }
  if (!process.env.TEAM_SMTP_PASS?.trim()) return { ok: false, reason: 'TEAM_SMTP_PASS not set' }

  const id = Number(submissionId)
  if (!Number.isFinite(id)) return { ok: false, reason: 'bad_id' }
  const payload = await getPayload({ config })
  const row = await loadRow(payload, id)
  if (!row) return { ok: false, reason: 'not_found' }
  if (row.nurture_stop_reason) return { ok: true, status: 'stopped', reason: row.nurture_stop_reason }
  if (row.nurture_step == null) return { ok: false, reason: 'not_enrolled' }
  // The team took the lead over (status set by hand without stopping the series).
  const leadStatus = isLeadStatus(row.lead_status) ? row.lead_status : null
  if (leadStatusStopsSeries(leadStatus)) {
    await stopNurture(payload, id, 'manual')
    return { ok: true, status: 'stopped', reason: `lead_status_${leadStatus}` }
  }
  if (row.final_letter_at) {
    await stopNurture(payload, id, 'finished')
    return { ok: true, status: 'stopped', reason: 'final_letter_sent' }
  }

  const current = Number(row.nurture_step)
  if (current >= NURTURE_LAST_STEP) {
    await stopNurture(payload, id, 'finished')
    return { ok: true, status: 'already_sent', step: current }
  }
  const nextMs = toMs(row.nurture_next_at)
  if (!options.force && (nextMs == null || nextMs > Date.now())) {
    return { ok: true, status: 'not_due' }
  }
  const step = (current + 1) as NurtureStep

  // Stop rules — cheapest first.
  const email = row.email?.trim() || ''
  if (!isUsableEmail(email)) {
    await stopNurture(payload, id, 'skipped')
    return { ok: true, status: 'stopped', reason: 'no_email' }
  }
  if (row.mail_opt_out || (await isMailUnsubscribed(email))) {
    await stopNurture(payload, id, 'unsubscribed')
    return { ok: true, status: 'stopped', reason: 'unsubscribed' }
  }
  if (await emailHasPaidAuditFunnelOrder(email, id)) {
    await stopNurture(payload, id, 'ordered')
    return { ok: true, status: 'stopped', reason: 'ordered' }
  }
  if (await hasNewerSubmission(payload, id, email)) {
    await stopNurture(payload, id, 'new_lead')
    return { ok: true, status: 'stopped', reason: 'new_lead' }
  }

  const locale = rowLocale(row)
  const audit = auditDataOf(row)
  const orderId = formatSubmissionTicketId('audit', id) || `#${id}`

  // The last letter is a gift of hand-made banners: never sent without them (even with `force`).
  let attachments: NurtureBanner[] = []
  if (step === NURTURE_LAST_STEP) {
    const found = await findNurtureBanners(orderId)
    if (found.status !== 'ready') {
      const retryAt = nextFullHourMs(Date.now())
      await payload.db.drizzle.execute(sql`
        update contact_submissions
        set nurture_next_at = ${new Date(retryAt).toISOString()}::timestamptz, updated_at = now()
        where id = ${id} and nurture_step = ${current} and nurture_stop_reason is null
      `)
      const reason = found.status === 'missing' ? `missing ${found.missing.join(', ')}` : found.reason
      if (isBannerReminderHour(Date.now())) {
        await notifyTeamBanners({ id, email, site: audit.site, locale, orderId, dueMs: null, reason })
      }
      return { ok: true, status: 'waiting_banners', step, reason }
    }
    attachments = found.banners
  }

  const startedMs = toMs(row.nurture_started_at) ?? Date.now()
  const replied = await clientRepliedSince(email, new Date(startedMs))
  if (replied) {
    if (await stopNurture(payload, id, 'replied')) {
      await notifyTeamHotLead({ id, email, site: audit.site, locale, reason: 'replied', step: current, offer: offerShownTo(row) })
    }
    return { ok: true, status: 'stopped', reason: 'replied' }
  }

  // Pro ₪390 promo: opened by letter 2 for 72 hours (over before the last letter).
  const nowMs = Date.now()
  const proExpiresAtMs = step === NURTURE_PRO_STEP ? nowMs + NURTURE_PRO_PROMO_MS : null
  const site = resolveSiteUrl()
  const bulkMarks = nurtureHasBulkMarks(step)
  const links = {
    wa: bulkMarks ? buildMailClickUrl(id, step, 'wa') : nurtureWhatsAppUrl(locale, audit.site, orderId),
    report: clientReportUrl(row, locale),
    unsubscribe: buildMailUnsubscribeUrl(email, locale),
    pro: proExpiresAtMs != null ? buildProOfferCheckoutUrl(locale, id, proExpiresAtMs) : null,
    caseUrl: (slug: string) => siteUrlInLocale(site, `/portfolio/${slug}`, locale),
    pixel: bulkMarks ? buildMailOpenPixelUrl(id, `nurture_${step}` as MailOpenKind) : null,
  }
  const partner = Boolean(row.partner_fit)
  const offer = step === 1 ? nurtureOfferFor(row) : null
  const letter = buildNurtureLetter({ step, locale, orderId, audit, links, partner, offer })

  if (!(await claimNurtureSend(payload, id, current))) {
    return { ok: true, status: 'already_sent', reason: 'send_in_progress_or_done' }
  }
  try {
    await sendViaTeamSmtp(
      email,
      { subject: letter.subject, text: letter.text, html: letter.html },
      {
        fromName: letter.fromName,
        mailer: 'Erythro.ai audit nurture',
        ...(bulkMarks
          ? { listUnsubscribeUrl: buildMailUnsubscribeOneClickUrl(email, 'nurture'), listUnsubscribeOneClick: true }
          : {}),
        attachments: bannerAttachments(attachments),
      },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[auditNurture] step ${step} failed id=`, id, message)
    await releaseNurtureClaim(payload, id)
    return { ok: false, reason: message.slice(0, 300) }
  }

  // Team copy: no open pixel, direct WhatsApp, no unsubscribe link — opening or clicking
  // the copy must not count as the client's open/click or unsubscribe the client.
  await sendNurtureTeamCopy({
    clientEmail: email,
    step,
    orderId,
    site: audit.site,
    letter: buildNurtureLetter({
      step,
      locale,
      orderId,
      audit,
      partner,
      // Same offer as the client's letter: without it the copy shows the old text without a price.
      offer,
      links: { ...links, wa: nurtureWhatsAppUrl(locale, audit.site, orderId), unsubscribe: site, pixel: null },
    }),
    attachments: bannerAttachments(attachments),
  })

  const sentAt = Date.now()
  const finished = step >= NURTURE_LAST_STEP
  const nextDue = finished
    ? null
    : new Date(
        computeNurtureDueAt({
          step: (step + 1) as NurtureStep,
          startMs: startedMs,
          prevSentMs: sentAt,
          seed: id,
          nowMs: sentAt,
        }),
      ).toISOString()
  await payload.db.drizzle.execute(sql`
    update contact_submissions
    set nurture_step = ${step},
        nurture_last_sent_at = ${new Date(sentAt).toISOString()}::timestamptz,
        nurture_next_at = ${nextDue}::timestamptz,
        nurture_stop_reason = ${finished ? 'finished' : null},
        nurture_stopped_at = ${finished ? new Date(sentAt).toISOString() : null}::timestamptz,
        nurture_lock_at = null,
        final_letter_at = case when ${finished ? 1 : 0} = 1 then now() else final_letter_at end,
        final_letter_channel = case when ${finished ? 1 : 0} = 1 then 'email' else final_letter_channel end,
        lead_status = case when ${finished ? 1 : 0} = 1 and coalesce(lead_status, 'new') = 'new'
                           then 'silent' else lead_status end,
        lead_status_at = case when ${finished ? 1 : 0} = 1 and coalesce(lead_status, 'new') = 'new'
                              then now() else lead_status_at end,
        pro_offer_expires_at = coalesce(${proExpiresAtMs != null ? new Date(proExpiresAtMs).toISOString() : null}::timestamptz, pro_offer_expires_at),
        updated_at = now()
    where id = ${id}
  `)

  // Letter 1 sent (≈ 45 min after the report) → task for the team: the gift banners for the last
  // letter, ~2 days ahead. Planned date = letter 2 due → letter 3 two days later (it waits for the banners anyway).
  if (step === 1 && nextDue) {
    const lastDueMs = computeNurtureDueAt({
      step: NURTURE_LAST_STEP,
      startMs: startedMs,
      prevSentMs: Date.parse(nextDue),
      seed: id,
      nowMs: sentAt,
    })
    await notifyTeamBanners({
      id,
      email,
      site: audit.site,
      locale,
      orderId,
      dueMs: lastDueMs,
      reason: null,
    })
  }
  return { ok: true, status: 'sent', step }
}

/* ------------------------------------------------------------------ last letter banners */

function bannerAttachments(banners: NurtureBanner[]) {
  return banners.map((b) => ({ filename: b.filename, content: b.content, contentType: b.contentType }))
}

/** Start of the next hour + 1 min: a waiting last letter is re-checked once an hour. */
function nextFullHourMs(nowMs: number): number {
  const hour = 3600_000
  return Math.floor(nowMs / hour) * hour + hour + 60_000
}

/** Daily reminder slot for missing banners: 09:00–09:59 Israel time (hourly checks hit it once). */
function isBannerReminderHour(nowMs: number): boolean {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(nowMs))
  return Number(hour) === 9
}

/** Task / reminder to the team: make the gift banners and upload them to R2. */
async function notifyTeamBanners(input: {
  id: number
  email: string
  site: string
  locale: NurtureLocale
  orderId: string
  /** Last letter planned time (task after letter 1); null = already due (daily reminder). */
  dueMs: number | null
  /** Why the last letter is waiting (reminder only). */
  reason: string | null
  /** «after_talk» = the final letter after «Offer sent» + 7 silent days (task text differs). */
  context?: 'series' | 'after_talk'
}): Promise<void> {
  const folder = nurtureBannerFolder(input.orderId)
  const bucket = nurtureBannerBucket() ?? 'R2 не настроен'
  const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${input.id}`
  const when =
    input.dueMs != null
      ? new Date(input.dueMs).toLocaleString('ru-RU', {
          timeZone: 'Asia/Jerusalem',
          day: 'numeric',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
        })
      : null
  const subject =
    input.dueMs != null
      ? `🎨 Баннеры для ${input.orderId}: ${input.site} — последнее письмо ${when}`
      : `⏰ Последнее письмо ждёт баннеры: ${input.orderId}, ${input.site}`
  const text = [
    `Заявка ${input.orderId} (${input.site}, ${input.email}, язык ${input.locale}).`,
    input.dueMs != null
      ? input.context === 'after_talk'
        ? `Статус «Offer sent»: если клиент промолчит 7 дней, ${when} (Израиль) уйдёт последнее письмо — подарок: набор рекламных баннеров по тематике сайта. Если клиент напишет раньше, письмо отменится само. Без баннеров письмо не уйдёт.`
        : `Письмо 1 ушло. Последнее письмо (№${NURTURE_LAST_STEP}) — подарок: набор рекламных баннеров по тематике сайта. По графику ${when} (Израиль). Без баннеров письмо не уйдёт.`
      : `Последнее письмо пора отправлять, но баннеров нет (${input.reason ?? 'нет файлов'}). Письмо ждёт; напоминание раз в день. Если подарок не нужен — смените статус лида или остановите серию в админке.`,
    `Нужно 3 картинки (JPG, PNG или WebP), формат в имени файла: 16x9, 1x1, 9x16 — например 16x9.jpg, 1x1.jpg, 9x16.jpg.`,
    `Загрузить: Cloudflare R2 → бакет ${bucket} → папка ${folder}`,
    'Когда все три файла на месте, письмо уйдёт клиенту вложением в течение часа (не раньше даты по графику).',
    `Админка: ${admin}`,
  ].join('\n\n')
  const html = text
    .split('\n\n')
    .map((p) => `<p style="margin:0 0 12px;font-family:Arial,sans-serif;">${escapeNoteHtml(p)}</p>`)
    .join('')
  try {
    await sendViaTeamSmtp(TEAM_MAILBOX, { subject, text, html }, {
      fromName: 'Erythro.ai funnel',
      mailer: 'Erythro.ai audit nurture',
    })
  } catch (err) {
    console.error(
      '[auditNurture] banners notify failed id=',
      input.id,
      err instanceof Error ? err.message.slice(0, 200) : err,
    )
  }
}

/** Every series letter is copied here as «Копия. Письмо №N». `AUDIT_NURTURE_COPY_TO=off` disables. */
const NURTURE_COPY_TO_DEFAULT = 'erythro.ai@gmail.com'

function nurtureCopyRecipient(): string | null {
  const raw = process.env.AUDIT_NURTURE_COPY_TO?.trim()
  if (!raw) return NURTURE_COPY_TO_DEFAULT
  return raw.toLowerCase() === 'off' || !raw.includes('@') ? null : raw
}

function escapeNoteHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Best-effort copy of a sent series letter for the team; a failure is only logged. */
async function sendNurtureTeamCopy(input: {
  clientEmail: string
  step: NurtureStep
  orderId: string
  site: string
  letter: ReturnType<typeof buildNurtureLetter>
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>
}): Promise<void> {
  const copyTo = nurtureCopyRecipient()
  if (!copyTo || copyTo.toLowerCase() === input.clientEmail.toLowerCase()) return
  const note = `КОПИЯ · письмо №${input.step} из ${NURTURE_LAST_STEP} · кому: ${input.clientEmail} · заказ ${input.orderId} · ${input.site}`
  try {
    await sendViaTeamSmtp(
      copyTo,
      {
        subject: `Копия. Письмо №${input.step}: ${input.letter.subject}`,
        text: `${note}\n${'-'.repeat(40)}\n\n${input.letter.text}`,
        html: input.letter.html.replace(
          /<body([^>]*)>/,
          `<body$1>\n<div dir="ltr" style="margin:0;padding:10px 16px;background:#f3f4f6;border-bottom:1px solid #d1d5db;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#374151;direction:ltr;text-align:left;">${escapeNoteHtml(note)}</div>`,
        ),
      },
      {
        fromName: input.letter.fromName,
        mailer: 'Erythro.ai audit nurture (copy)',
        appendToSent: false,
        attachments: input.attachments,
      },
    )
  } catch (err) {
    console.warn(
      `[auditNurture] copy of step ${input.step} failed:`,
      err instanceof Error ? err.message.slice(0, 200) : err,
    )
  }
}

/* ------------------------------------------------------------------ final letter after «offer sent» */

/** WhatsApp chat link to the client with the gift text prefilled (Israeli 05… → 9725…). */
function clientWhatsAppLink(phone: string | null, text: string): string | null {
  let digits = (phone || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = `972${digits.slice(1)}`
  if (digits.length < 9) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function noteHtml(text: string): string {
  return text
    .split('\n\n')
    .map(
      (p) =>
        `<p style="margin:0 0 12px;font-family:Arial,sans-serif;white-space:pre-wrap;">${escapeNoteHtml(p)}</p>`,
    )
    .join('')
}

/**
 * Admin set «Offer sent» (collection afterChange): task for the team to make the gift banners
 * before the planned final letter. Best-effort.
 */
export async function notifyFinalLetterScheduled(doc: Record<string, unknown>): Promise<void> {
  const id = Number(doc.id)
  const dueMs = toMs(doc.finalLetterDueAt)
  if (!Number.isFinite(id) || dueMs == null) return
  const summary =
    doc.auditSummary && typeof doc.auditSummary === 'object'
      ? (doc.auditSummary as { reportLang?: unknown; locale?: unknown })
      : null
  const locale = resolveProOfferLocale({
    reportLang:
      typeof summary?.reportLang === 'string'
        ? summary.reportLang
        : typeof summary?.locale === 'string'
          ? summary.locale
          : null,
    auditLanguage: typeof doc.auditLanguage === 'string' ? doc.auditLanguage : null,
    locale: typeof doc.locale === 'string' ? doc.locale : null,
  })
  const website = typeof doc.website === 'string' ? doc.website : ''
  await notifyTeamBanners({
    id,
    email: typeof doc.email === 'string' ? doc.email : '',
    site: displayDomain(website) || website.trim(),
    locale,
    orderId: formatSubmissionTicketId('audit', id) || `#${id}`,
    dueMs,
    reason: null,
    context: 'after_talk',
  })
}

/** «The client wrote again after our offer»: the final letter is cancelled. Best-effort. */
async function notifyTeamWroteAgain(input: { id: number; email: string; site: string }): Promise<void> {
  const orderId = formatSubmissionTicketId('audit', input.id) || `#${input.id}`
  const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${input.id}`
  const text = [
    `Заявка ${orderId} (${input.site}, ${input.email}): клиент снова написал после нашего предложения — ответ в INBOX team@.`,
    'Статус лида → «In dialogue», последнее письмо (подарок) отменено.',
    `Админка: ${admin}`,
  ].join('\n\n')
  try {
    await sendViaTeamSmtp(
      TEAM_MAILBOX,
      { subject: `💬 ${orderId}: ${input.site} — клиент снова написал`, text, html: noteHtml(text) },
      { fromName: 'Erythro.ai funnel', mailer: 'Erythro.ai audit nurture' },
    )
  } catch (err) {
    console.error('[auditNurture] wrote-again notify failed id=', input.id, err instanceof Error ? err.message.slice(0, 200) : err)
  }
}

/**
 * The client cannot be emailed (no address, opted out or unsubscribed): the final letter goes to the
 * team with the banners attached and a ready WhatsApp text. Throws on failure (send is retried).
 */
async function sendTeamWhatsAppGift(input: {
  id: number
  email: string
  phone: string | null
  site: string
  locale: NurtureLocale
  orderId: string
  text: string
  attachments: NurtureBanner[]
}): Promise<void> {
  const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${input.id}`
  const chat = clientWhatsAppLink(input.phone, input.text)
  const body = [
    `Заявка ${input.orderId} (${input.site}, язык ${input.locale}). Клиент 7 дней молчит после нашего предложения. Письмом подарок отправить нельзя (${input.email ? 'клиент отказался от писем' : 'нет e-mail'}), поэтому отправьте его в WhatsApp.`,
    chat
      ? `1. Откройте чат с клиентом (текст уже вставлен): ${chat}`
      : '1. Откройте чат с клиентом в WhatsApp (телефона в заявке нет — найдите переписку).',
    '2. Прикрепите три баннера из вложений этого письма.',
    `3. Текст сообщения:\n\n${input.text}`,
    'Статус лида уже «Silent — final letter sent». Если клиент ответит — смените статус в админке.',
    `Админка: ${admin}`,
  ].join('\n\n')
  await sendViaTeamSmtp(
    TEAM_MAILBOX,
    { subject: `📲 Подарок в WhatsApp: ${input.orderId}, ${input.site}`, text: body, html: noteHtml(body) },
    {
      fromName: 'Erythro.ai funnel',
      mailer: 'Erythro.ai audit nurture',
      attachments: bannerAttachments(input.attachments),
    },
  )
}

async function claimFinalSend(payload: Payload, id: number): Promise<boolean> {
  const res = await payload.db.drizzle.execute(sql`
    update contact_submissions
    set nurture_lock_at = now()
    where id = ${id}
      and lead_status = 'offer_sent'
      and final_letter_at is null
      and (
        nurture_lock_at is null
        or nurture_lock_at < now() - make_interval(secs => ${NURTURE_LOCK_TTL_SEC})
      )
    returning id
  `)
  return rowsOf(res).length > 0
}

/**
 * Final letter after «Offer sent» + 7 silent days: gift banners, «our offer still stands», and the
 * partnership paragraph for colleagues. Email when allowed, otherwise handed to the team for
 * WhatsApp. Cancelled if the client wrote again or ordered.
 */
export async function trySendFinalLetter(submissionId: number | string): Promise<SendNurtureResult> {
  if (!isAuditNurtureEnabled()) return { ok: true, status: 'disabled' }
  if (!process.env.TEAM_SMTP_PASS?.trim()) return { ok: false, reason: 'TEAM_SMTP_PASS not set' }

  const id = Number(submissionId)
  if (!Number.isFinite(id)) return { ok: false, reason: 'bad_id' }
  const payload = await getPayload({ config })
  const row = await loadRow(payload, id)
  if (!row) return { ok: false, reason: 'not_found' }
  if (row.lead_status !== 'offer_sent' || row.final_letter_at) {
    await payload.db.drizzle.execute(
      sql`update contact_submissions set final_letter_due_at = null where id = ${id}`,
    )
    return { ok: true, status: 'stopped', reason: 'not_offer_sent' }
  }
  const dueMs = toMs(row.final_letter_due_at)
  if (dueMs == null || dueMs > Date.now()) return { ok: true, status: 'not_due' }

  const email = row.email?.trim() || ''
  const hasEmail = isUsableEmail(email)
  const locale = rowLocale(row)
  const audit = auditDataOf(row)
  const orderId = formatSubmissionTicketId('audit', id) || `#${id}`

  if (hasEmail && (await emailHasPaidAuditFunnelOrder(email, id))) {
    await setLeadStatus(payload, id, 'client', { cancelFinal: true })
    return { ok: true, status: 'stopped', reason: 'ordered' }
  }
  const statusAtMs = toMs(row.lead_status_at)
  if (hasEmail && statusAtMs != null && (await clientRepliedSince(email, new Date(statusAtMs)))) {
    await setLeadStatus(payload, id, 'in_dialog', { cancelFinal: true })
    await notifyTeamWroteAgain({ id, email, site: audit.site })
    return { ok: true, status: 'stopped', reason: 'wrote_again' }
  }

  const found = await findNurtureBanners(orderId)
  if (found.status !== 'ready') {
    await payload.db.drizzle.execute(sql`
      update contact_submissions
      set final_letter_due_at = ${new Date(nextFullHourMs(Date.now())).toISOString()}::timestamptz, updated_at = now()
      where id = ${id} and lead_status = 'offer_sent' and final_letter_at is null
    `)
    const reason = found.status === 'missing' ? `missing ${found.missing.join(', ')}` : found.reason
    if (isBannerReminderHour(Date.now())) {
      await notifyTeamBanners({ id, email, site: audit.site, locale, orderId, dueMs: null, reason, context: 'after_talk' })
    }
    return { ok: true, status: 'waiting_banners', step: NURTURE_LAST_STEP, reason }
  }
  const attachments = found.banners

  const canEmail = hasEmail && !row.mail_opt_out && !(await isMailUnsubscribed(email))
  if (!(await claimFinalSend(payload, id))) {
    return { ok: true, status: 'already_sent', reason: 'send_in_progress_or_done' }
  }

  const site = resolveSiteUrl()
  const partner = Boolean(row.partner_fit)
  const links = {
    wa: buildMailClickUrl(id, NURTURE_LAST_STEP, 'wa'),
    report: clientReportUrl(row, locale),
    unsubscribe: hasEmail ? buildMailUnsubscribeUrl(email, locale) : site,
    pro: null,
    caseUrl: (slug: string) => siteUrlInLocale(site, `/portfolio/${slug}`, locale),
    pixel: buildMailOpenPixelUrl(id, `nurture_${NURTURE_LAST_STEP}` as MailOpenKind),
  }
  const base = { step: NURTURE_LAST_STEP, locale, orderId, audit, partner, variant: 'after_talk' as const }
  const channel = canEmail ? 'email' : 'whatsapp'
  try {
    if (canEmail) {
      const letter = buildNurtureLetter({ ...base, links })
      await sendViaTeamSmtp(
        email,
        { subject: letter.subject, text: letter.text, html: letter.html },
        {
          fromName: letter.fromName,
          mailer: 'Erythro.ai audit nurture',
          listUnsubscribeUrl: buildMailUnsubscribeOneClickUrl(email, 'nurture'),
          listUnsubscribeOneClick: true,
          attachments: bannerAttachments(attachments),
        },
      )
      await sendNurtureTeamCopy({
        clientEmail: email,
        step: NURTURE_LAST_STEP,
        orderId,
        site: audit.site,
        letter: buildNurtureLetter({
          ...base,
          links: { ...links, wa: nurtureWhatsAppUrl(locale, audit.site, orderId), unsubscribe: site, pixel: null },
        }),
        attachments: bannerAttachments(attachments),
      })
    } else {
      const waLetter = buildNurtureLetter({ ...base, channel: 'whatsapp', links: { ...links, pixel: null } })
      await sendTeamWhatsAppGift({
        id,
        email: hasEmail ? email : '',
        phone: row.phone,
        site: audit.site,
        locale,
        orderId,
        text: nurtureLetterPlainBody(waLetter),
        attachments,
      })
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[auditNurture] final letter failed id=', id, message)
    await releaseNurtureClaim(payload, id)
    return { ok: false, reason: message.slice(0, 300) }
  }

  await payload.db.drizzle.execute(sql`
    update contact_submissions
    set final_letter_at = now(),
        final_letter_channel = ${channel},
        final_letter_due_at = null,
        nurture_last_sent_at = case when ${channel} = 'email' then now() else nurture_last_sent_at end,
        nurture_lock_at = null,
        lead_status = 'silent',
        lead_status_at = now(),
        updated_at = now()
    where id = ${id}
  `)
  return { ok: true, status: 'sent', step: NURTURE_LAST_STEP, reason: channel }
}

/** Cron: enroll fresh audits, then send every due letter (bounded per run). */
export async function runAuditNurture(limit = 20): Promise<{
  enabled: boolean
  scanned: number
  results: Array<Record<string, unknown>>
}> {
  if (!isAuditNurtureEnabled()) return { enabled: false, scanned: 0, results: [] }
  const payload = await getPayload({ config })
  const enrolled = await enrollNurtureCandidates(limit)
  const res = await payload.db.drizzle.execute(sql`
    select id from contact_submissions
    where nurture_next_at is not null
      and nurture_next_at <= now()
      and nurture_stop_reason is null
      and coalesce(nurture_step, 0) < ${NURTURE_LAST_STEP}
    order by nurture_next_at
    limit ${limit}
  `)
  const due = rowsOf<{ id: number }>(res)
  const results: Array<Record<string, unknown>> = enrolled.results.map((r) => ({ ...r }))
  for (const row of due) {
    const result = await trySendNurtureStep(row.id)
    results.push({
      id: row.id,
      action: 'nurture_send',
      ok: result.ok,
      ...(result.ok ? { status: result.status, step: result.step, reason: result.reason } : { reason: result.reason }),
    })
  }

  // Final letter after «Offer sent» + 7 silent days.
  const finalRes = await payload.db.drizzle.execute(sql`
    select id from contact_submissions
    where final_letter_due_at is not null
      and final_letter_due_at <= now()
      and final_letter_at is null
    order by final_letter_due_at
    limit ${limit}
  `)
  const finalDue = rowsOf<{ id: number }>(finalRes)
  for (const row of finalDue) {
    const result = await trySendFinalLetter(row.id)
    results.push({
      id: row.id,
      action: 'final_letter',
      ok: result.ok,
      ...(result.ok ? { status: result.status, reason: result.reason } : { reason: result.reason }),
    })
  }
  return { enabled: true, scanned: enrolled.scanned + due.length + finalDue.length, results }
}

/* ------------------------------------------------------------------ click */

/**
 * «Review in WhatsApp» click: log it; a real (non-scanner) click stops the series and alerts
 * the team. Returns the WhatsApp URL to redirect to.
 */
export async function handleNurtureClick(input: {
  submissionId: number
  step: number
  userAgent: string | null
  isScanner: (sentAtMs: number | null) => boolean
}): Promise<string> {
  const payload = await getPayload({ config })
  const row = await loadRow(payload, input.submissionId)
  const locale: NurtureLocale = row ? rowLocale(row) : 'en'
  const site = row ? auditDataOf(row).site : ''
  const orderId = formatSubmissionTicketId('audit', input.submissionId) || `#${input.submissionId}`
  const target = nurtureWhatsAppUrl(locale, site, orderId)
  if (!row) return target

  const scanner = input.isScanner(toMs(row.nurture_last_sent_at))
  await payload.db.drizzle.execute(sql`
    insert into mail_clicks (submission_id, kind, target, user_agent)
    values (${input.submissionId}, ${`nurture_${input.step}`}, ${scanner ? 'wa_scanner' : 'wa'}, ${(input.userAgent || '').slice(0, 200)})
  `)
  if (scanner) return target

  const hot = {
    id: input.submissionId,
    email: row.email?.trim() || '',
    site,
    locale,
    reason: 'clicked' as const,
    step: input.step,
    offer: offerShownTo(row),
  }
  if (await stopNurture(payload, input.submissionId, 'clicked')) {
    await notifyTeamHotLead(hot)
  } else if (input.step >= NURTURE_LAST_STEP && row.final_letter_at && row.lead_status === 'silent') {
    // (step 5 = the final letter of the old 5-letter series, links in it keep working)
    // Click in the final letter after «Offer sent»: the series is long stopped — still a hot lead.
    await setLeadStatus(payload, input.submissionId, 'replied')
    await notifyTeamHotLead(hot)
  }
  return target
}

/* ------------------------------------------------------------------ report screen WhatsApp */

/**
 * WhatsApp button on the landing report screen (`/api/audit/report-wa-click`, key already checked):
 * the client is writing to us — stop the series (or keep it from starting) and alert the team once.
 * Free audits only. A click after the series ended («Silent») is a hot lead again.
 * Returns what happened (for the route's log only).
 */
export async function handleReportWhatsAppClick(
  submissionId: number,
): Promise<'stopped' | 'hot_again' | 'ignored'> {
  const payload = await getPayload({ config })
  const free = await payload.db.drizzle.execute(sql`
    select id from contact_submissions
    where id = ${submissionId} and source = 'audit'
      and lower(coalesce(plan_slug, '')) in ('', 'audit-free', 'free')
    limit 1
  `)
  if (!rowsOf(free).length) return 'ignored'
  const row = await loadRow(payload, submissionId)
  if (!row) return 'ignored'

  const hot = {
    id: submissionId,
    email: row.email?.trim() || '',
    site: auditDataOf(row).site,
    locale: rowLocale(row),
    reason: 'report_wa' as const,
    step: row.nurture_step,
    offer: offerShownTo(row),
  }
  if (await stopNurture(payload, submissionId, 'clicked')) {
    await notifyTeamHotLead(hot)
    return 'stopped'
  }
  if (row.lead_status === 'silent') {
    await setLeadStatus(payload, submissionId, 'replied')
    await notifyTeamHotLead(hot)
    return 'hot_again'
  }
  return 'ignored'
}
