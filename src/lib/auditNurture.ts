/**
 * Free audit → follow-up series (5 letters / 12 days) → free report review.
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
import { buildAuditReportPath } from '@/lib/auditReport'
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
  nurtureNotBefore,
  nurtureWhatsAppUrl,
  type NurtureAuditData,
  type NurtureLocale,
  type NurtureStep,
} from '@/lib/auditNurtureCopy'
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

/** Pro ₪390 promo inside the series: letter 3 opens it for this long. */
export const NURTURE_PRO_PROMO_MS = 72 * 60 * 60 * 1000
/** Only audits whose report is this fresh are enrolled (no letters to old leads at rollout). */
export const NURTURE_ENROLL_MAX_AGE_HOURS = 48
export const NURTURE_LOCK_TTL_SEC = 10 * 60

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!raw || raw === '[SENSITIVE]' || raw.startsWith('YOUR_')) {
    return 'https://erythro.ai'
  }
  return raw.replace(/\/+$/, '')
}

function rowsOf<T>(result: unknown): T[] {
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

type NurtureRow = {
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
}

async function loadRow(payload: Payload, id: number): Promise<NurtureRow | null> {
  const res = await payload.db.drizzle.execute(sql`
    select id, email, website, locale, audit_language, audit_summary, audit_score,
           report_access_token, mail_opt_out, nurture_step, nurture_next_at,
           nurture_started_at, nurture_last_sent_at, nurture_stop_reason, pro_offer_expires_at
    from contact_submissions
    where id = ${id} and source = 'audit'
    limit 1
  `)
  return rowsOf<NurtureRow>(res)[0] ?? null
}

function rowLocale(row: NurtureRow): NurtureLocale {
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

function auditDataOf(row: NurtureRow): NurtureAuditData {
  const summary = row.audit_summary
  const score = row.audit_score == null ? null : Math.round(Number(row.audit_score))
  const pagespeed = pagespeedFromAuditSummary(summary)
  return {
    site: displayDomain(row.website || '') || (row.website || '').trim(),
    score: Number.isFinite(score) ? score : null,
    pillars: pillarsFromAuditSummary(summary),
    mobilePerf: pagespeed?.mobile?.performance ?? null,
    lcp: pagespeed?.mobile?.lcp ?? null,
  }
}

/* ------------------------------------------------------------------ stop */

/**
 * Stop the series for good (idempotent: the first reason wins).
 * Returns true when this call stopped it.
 */
export async function stopNurture(
  payload: Payload,
  id: number,
  reason: NurtureStopReason,
): Promise<boolean> {
  const res = await payload.db.drizzle.execute(sql`
    update contact_submissions
    set nurture_stop_reason = ${reason},
        nurture_stopped_at = now(),
        nurture_next_at = null,
        nurture_lock_at = null,
        updated_at = now()
    where id = ${id} and nurture_stop_reason is null
    returning id
  `)
  return rowsOf(res).length > 0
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
 * Did the client write to team@ since the series started? (IMAP INBOX, `FROM` + `SINCE`,
 * day granularity). Null when IMAP is unavailable — the caller then sends anyway.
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
      return Array.isArray(found) && found.length > 0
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
  reason: 'clicked' | 'replied'
  step: number | null
}): Promise<void> {
  const orderId = formatSubmissionTicketId('audit', input.id) || `#${input.id}`
  const what =
    input.reason === 'clicked'
      ? `нажал «Разбор в WhatsApp» в письме ${input.step ?? '?'} — проверьте WhatsApp`
      : `ответил на письмо цепочки — ответ в INBOX team@`
  const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${input.id}`
  const subject = `🔥 Горячий лид ${orderId}: ${input.site} — ${input.reason === 'clicked' ? 'клик «разбор»' : 'ответ'}`
  const text = [
    `Заявка ${orderId} (${input.site}, ${input.email}, язык ${input.locale}) ${what}.`,
    'Цепочка писем остановлена. На лендинге обещан ответ до 2 часов.',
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

    const due = computeNurtureDueAt({
      startMs: now,
      step: 1,
      seed: id,
      notBeforeMs: nurtureNotBefore(now, null),
    })
    await payload.db.drizzle.execute(sql`
      update contact_submissions
      set nurture_step = 0,
          nurture_started_at = now(),
          nurture_next_at = ${stop ? null : new Date(due).toISOString()}::timestamptz,
          nurture_stop_reason = ${stop},
          nurture_stopped_at = ${stop ? new Date(now).toISOString() : null}::timestamptz,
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

  // Letter 5 is a gift of hand-made banners: never sent without them (even with `force`).
  let attachments: NurtureBanner[] = []
  if (step === 5) {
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
      await notifyTeamHotLead({ id, email, site: audit.site, locale, reason: 'replied', step: current })
    }
    return { ok: true, status: 'stopped', reason: 'replied' }
  }

  // Pro ₪390 promo: opened by letter 3 (72h), reused by the letter 4 P.S. while still valid.
  const nowMs = Date.now()
  const existingProExp = toMs(row.pro_offer_expires_at)
  const proExpiresAtMs =
    step === 3 ? nowMs + NURTURE_PRO_PROMO_MS : existingProExp != null && existingProExp > nowMs + 2 * 3600_000 ? existingProExp : null
  const site = resolveSiteUrl()
  const token = row.report_access_token?.trim() || ''
  const links = {
    wa: buildMailClickUrl(id, step, 'wa'),
    report: token ? `${site}${buildAuditReportPath(id, token, locale)}` : null,
    unsubscribe: buildMailUnsubscribeUrl(email, locale),
    pro:
      (step === 3 || step === 4) && proExpiresAtMs != null
        ? buildProOfferCheckoutUrl(locale, id, proExpiresAtMs)
        : null,
    proExpiresAtMs,
    caseUrl: (slug: string) => siteUrlInLocale(site, `/portfolio/${slug}`, locale),
    pixel: buildMailOpenPixelUrl(id, `nurture_${step}` as MailOpenKind),
  }
  const letter = buildNurtureLetter({ step, locale, orderId, audit, links })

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
        listUnsubscribeUrl: buildMailUnsubscribeOneClickUrl(email, 'nurture'),
        listUnsubscribeOneClick: true,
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
          startMs: startedMs,
          step: (step + 1) as NurtureStep,
          seed: id,
          notBeforeMs: nurtureNotBefore(sentAt, sentAt),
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
        pro_offer_expires_at = coalesce(${step === 3 && proExpiresAtMs != null ? new Date(proExpiresAtMs).toISOString() : null}::timestamptz, pro_offer_expires_at),
        updated_at = now()
    where id = ${id}
  `)

  // Letter 4 sent → the team has until letter 5 to make and upload the gift banners.
  if (step === 4 && nextDue) {
    await notifyTeamBanners({
      id,
      email,
      site: audit.site,
      locale,
      orderId,
      dueMs: Date.parse(nextDue),
      reason: null,
    })
  }
  return { ok: true, status: 'sent', step }
}

/* ------------------------------------------------------------------ letter 5 banners */

function bannerAttachments(banners: NurtureBanner[]) {
  return banners.map((b) => ({ filename: b.filename, content: b.content, contentType: b.contentType }))
}

/** Start of the next hour + 1 min: a waiting letter 5 is re-checked once an hour. */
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
  /** Letter 5 planned time (task after letter 4); null = already due (daily reminder). */
  dueMs: number | null
  /** Why letter 5 is waiting (reminder only). */
  reason: string | null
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
      ? `🎨 Баннеры для ${input.orderId}: ${input.site} — письмо 5 ${when}`
      : `⏰ Письмо 5 ждёт баннеры: ${input.orderId}, ${input.site}`
  const text = [
    `Заявка ${input.orderId} (${input.site}, ${input.email}, язык ${input.locale}).`,
    input.dueMs != null
      ? `Письмо 4 ушло. Письмо 5 — подарок: набор рекламных баннеров по тематике сайта. По графику ${when} (Израиль). Без баннеров письмо не уйдёт.`
      : `Письмо 5 пора отправлять, но баннеров нет (${input.reason ?? 'нет файлов'}). Письмо ждёт; напоминание раз в день. Если подарок не нужен — остановите серию в админке.`,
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
  return { enabled: true, scanned: enrolled.scanned + due.length, results }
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

  if (await stopNurture(payload, input.submissionId, 'clicked')) {
    await notifyTeamHotLead({
      id: input.submissionId,
      email: row.email?.trim() || '',
      site,
      locale,
      reason: 'clicked',
      step: input.step,
    })
  }
  return target
}
