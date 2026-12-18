/**
 * «Start» answer to letter 1 (docs/architecture/audit-nurture-funnel.md §16).
 *
 * 1. Reply watcher: every few minutes reads team@ INBOX for letters from leads that got the priced letter 1.
 *    «start» → status «Said start»; any other answer from a running series → series stopped + «🔥» note
 *    right away (before, the reply was only seen when the next letter was due — up to a day later).
 * 2. Agreement: for every «start» (email, or status set by hand after WhatsApp) — the «before» measurement
 *    (median of 5 PageSpeed runs on mobile when speed is in scope; the audit's scales for the rest), the
 *    agreement draft in the client's language into team@ Drafts (answering their letter) and a «🟢» note.
 *
 * Nothing is sent to the client by this module: the team reads the draft and sends it.
 * Runs from `/api/cron/start-reply`. All writes are raw SQL (PIT-113).
 */
import { getPayload, type Payload } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import config from '@payload-config'
import { ImapFlow } from 'imapflow'
import MailComposer from 'nodemailer/lib/mail-composer/index.js'
import { sendViaTeamSmtp, TEAM_MAILBOX } from '@/lib/auditProOffer'
import {
  auditDataOf,
  loadRow,
  notifyTeamHotLead,
  offerShownTo,
  resolveSiteUrl,
  rowLocale,
  rowsOf,
  stopNurture,
  summaryField,
  type NurtureRow,
} from '@/lib/auditNurture'
import {
  isAuditNurtureEnabled,
  NURTURE_PRICED_OFFER_SINCE_MS,
  nurtureLetterOneDeal,
  pickNurtureOffer,
} from '@/lib/auditNurtureCopy'
import { serverAdminRoute } from '@/lib/adminRoute'
import {
  buildStartAgreement,
  detectReplyIntent,
  isAutoReply,
  startCoversSpeed,
  startPrecheck,
  stripQuotedReply,
  type StartSpeedMeasure,
} from '@/lib/startReplyCopy'
import { formatSubmissionTicketId } from '@/lib/submissionTicket'

/** Leads watched for replies: priced letter 1 (since 2026-12-18), series started within this window. */
const WATCH_DAYS = 30
const WATCH_LIMIT = 60
/*
 * WATCH_STATUSES (inlined in the SQL): new, replied, offer_sent, in_dialog — the client is still talking
 * to us. Not watched: start (already), client, lost, do_not_contact, silent.
 */
/** Stored client words (admin + team note). */
const REPLY_TEXT_MAX = 2000
/** PageSpeed: 5 runs, median; each run is capped, the whole measurement too (route limit 300 s). */
const PSI_RUNS = 5
const PSI_RUN_TIMEOUT_MS = 70_000
const PSI_BUDGET_MS = 210_000

function imapClient(pass: string): ImapFlow {
  const port = Number(process.env.IMAP_PORT?.trim() || 993)
  return new ImapFlow({
    host: process.env.IMAP_HOST?.trim() || 'imap.hostinger.com',
    port: Number.isFinite(port) ? port : 993,
    secure: true,
    auth: { user: TEAM_MAILBOX, pass },
    logger: false,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 20_000,
  })
}

async function closeImap(client: ImapFlow): Promise<void> {
  try {
    await client.logout()
  } catch {
    client.close()
  }
}

function errText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 200)
}

/* ------------------------------------------------------------------ reply watcher */

type WatchRow = {
  id: number
  email: string
  nurture_started_at: string
  reply_scan_at: string | null
  nurture_stop_reason: string | null
  lead_status: string | null
}

/** Minimal shape of imapflow's body structure (its types are not exported from the package root). */
type BodyNode = { part?: string; type: string; disposition?: string; childNodes?: BodyNode[] }

/** First readable text part: text/plain wins, text/html is the fallback; attachments skipped. */
function findTextPart(node: BodyNode | undefined): { part: string; html: boolean } | null {
  if (!node) return null
  let html: string | null = null
  const walk = (n: BodyNode): string | null => {
    if (n.childNodes?.length) {
      for (const child of n.childNodes) {
        const hit = walk(child)
        if (hit) return hit
      }
      return null
    }
    if (n.disposition?.toLowerCase() === 'attachment') return null
    const type = n.type.toLowerCase()
    if (type === 'text/plain') return n.part || '1'
    if (type === 'text/html' && !html) html = n.part || '1'
    return null
  }
  const plain = walk(node)
  if (plain) return { part: plain, html: false }
  return html ? { part: html, html: true } : null
}

function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<blockquote[\s\S]*$/i, ' ') // Gmail / Outlook quote
    .replace(/<div[^>]+(gmail_quote|divRplyFwdMsg)[\s\S]*$/i, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
}

async function readStream(stream: NodeJS.ReadableStream, maxBytes = 200_000): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of stream as AsyncIterable<Buffer | string>) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    size += buf.length
    if (size <= maxBytes) chunks.push(buf)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function headerValue(raw: Buffer | undefined, name: string): string | null {
  if (!raw) return null
  const m = new RegExp(`^${name}:\\s*(.+)$`, 'im').exec(raw.toString('utf8'))
  return m ? m[1].trim() : null
}

type ClientMail = { uid: number; at: number; subject: string | null; messageId: string | null; text: string }

/** Letters from this address that arrived after `afterMs`, oldest first (auto-replies dropped). */
async function lettersFrom(client: ImapFlow, email: string, afterMs: number): Promise<ClientMail[]> {
  const found = await client.search({ from: email, since: new Date(afterMs - 24 * 3600_000) }, { uid: true })
  if (!Array.isArray(found) || found.length === 0) return []
  type Meta = { uid: number; at: number; subject: string | null; messageId: string | null; text: { part: string; html: boolean } | null }
  const metas: Meta[] = []
  // Read the whole fetch stream before any other command (imapflow runs one command at a time).
  for await (const msg of client.fetch(
    found,
    { uid: true, internalDate: true, envelope: true, bodyStructure: true, headers: ['auto-submitted', 'precedence'] },
    { uid: true },
  )) {
    const at = msg.internalDate ? new Date(msg.internalDate).getTime() : NaN
    if (!Number.isFinite(at) || at <= afterMs) continue
    const subject = msg.envelope?.subject ?? null
    if (
      isAutoReply({
        subject,
        autoSubmitted: headerValue(msg.headers, 'auto-submitted'),
        precedence: headerValue(msg.headers, 'precedence'),
      })
    ) {
      continue
    }
    metas.push({
      uid: msg.uid,
      at,
      subject,
      messageId: msg.envelope?.messageId ?? null,
      text: findTextPart(msg.bodyStructure as BodyNode | undefined),
    })
  }
  metas.sort((a, b) => a.at - b.at)
  const out: ClientMail[] = []
  for (const m of metas) {
    let text = ''
    if (m.text) {
      const dl = await client.download(String(m.uid), m.text.part, { uid: true })
      if (dl.content) {
        const body = await readStream(dl.content)
        text = m.text.html ? htmlToText(body) : body
      }
    }
    out.push({ uid: m.uid, at: m.at, subject: m.subject, messageId: m.messageId, text })
  }
  return out
}

/** «Start» from an email: status, client words and thread data for the draft (once per lead). */
async function markStartFromEmail(payload: Payload, id: number, mail: ClientMail, words: string): Promise<boolean> {
  // The series stops quietly: the «🟢» note with the draft replaces the «🔥» one.
  await stopNurture(payload, id, 'replied')
  const res = await payload.db.drizzle.execute(sql`
    update contact_submissions
    set start_said_at = now(),
        start_source = 'email',
        start_reply_text = ${words.slice(0, REPLY_TEXT_MAX)},
        start_message_id = ${mail.messageId},
        start_subject = ${mail.subject},
        lead_status = 'start',
        lead_status_at = now(),
        final_letter_due_at = null,
        updated_at = now()
    where id = ${id} and start_said_at is null
    returning id
  `)
  return rowsOf(res).length > 0
}

export type WatchResult = { id: number; action: string }

/**
 * One IMAP session over all watched leads. Each letter is looked at once (`reply_scan_at`).
 * Returns null when IMAP is not configured or failed (logged).
 */
export async function watchClientReplies(payload: Payload): Promise<WatchResult[] | null> {
  const pass = process.env.TEAM_SMTP_PASS?.trim()
  if (!pass) return null
  const res = await payload.db.drizzle.execute(sql`
    select id, email, nurture_started_at, reply_scan_at, nurture_stop_reason, lead_status
    from contact_submissions
    where source = 'audit'
      and nurture_step is not null
      and email is not null and email <> ''
      and nurture_started_at >= ${new Date(NURTURE_PRICED_OFFER_SINCE_MS).toISOString()}::timestamptz
      and nurture_started_at > now() - make_interval(days => ${WATCH_DAYS})
      and start_said_at is null
      -- WATCH_STATUSES
      and coalesce(lead_status, 'new') in ('new', 'replied', 'offer_sent', 'in_dialog')
      and coalesce(nurture_stop_reason, '') not in ('unsubscribed', 'ordered', 'new_lead', 'skipped')
    order by id desc
    limit ${WATCH_LIMIT}
  `)
  const rows = rowsOf<WatchRow>(res)
  if (!rows.length) return []

  const results: WatchResult[] = []
  const client = imapClient(pass)
  try {
    await client.connect()
    const lock = await client.getMailboxLock('INBOX')
    try {
      for (const row of rows) {
        const id = Number(row.id)
        const fromMs = new Date(row.reply_scan_at ?? row.nurture_started_at).getTime()
        if (!Number.isFinite(fromMs)) continue
        const letters = await lettersFrom(client, row.email.trim(), fromMs)
        if (!letters.length) continue
        let lastAt = fromMs
        let handled = false
        for (const mail of letters) {
          lastAt = Math.max(lastAt, mail.at)
          if (handled) continue
          const words = stripQuotedReply(mail.text)
          const intent = detectReplyIntent(mail.text)
          if (intent === 'start') {
            if (await markStartFromEmail(payload, id, mail, words)) {
              results.push({ id, action: 'start_email' })
            }
            handled = true
          } else if (!row.nurture_stop_reason) {
            // Any other answer while the series runs: stop it and tell the team now.
            if (await stopNurture(payload, id, 'replied')) {
              const full = await loadRow(payload, id)
              if (full) {
                await notifyTeamHotLead({
                  id,
                  email: row.email,
                  site: auditDataOf(full).site,
                  locale: rowLocale(full),
                  reason: 'replied',
                  step: full.nurture_step,
                  offer: offerShownTo(full),
                  replyText: words,
                  asksReview: intent === 'review',
                })
              }
              results.push({ id, action: intent === 'review' ? 'reply_review' : 'reply' })
            }
            row.nurture_stop_reason = 'replied'
          }
          // Series already stopped and not a «start»: the team is in the conversation, nothing to do.
        }
        await payload.db.drizzle.execute(sql`
          update contact_submissions
          set reply_scan_at = ${new Date(lastAt).toISOString()}::timestamptz
          where id = ${id}
        `)
      }
    } finally {
      lock.release()
    }
    return results
  } catch (err) {
    console.warn('[startReply] reply watch failed:', errText(err))
    return null
  } finally {
    await closeImap(client)
  }
}

/* ------------------------------------------------------------------ «before» measurement */

function median(values: number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

function homeUrl(website: string | null): string | null {
  const raw = website?.trim()
  if (!raw) return null
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    return u.toString()
  } catch {
    return null
  }
}

/**
 * Median of PageSpeed mobile runs (performance score, LCP, server response). Runs one after another:
 * parallel runs of one URL share the lab and skew each other. `PAGESPEED_API_KEY` (same key as the
 * audit worker) when set; without it Google's anonymous quota is small.
 */
export async function measurePageSpeedMobile(url: string): Promise<StartSpeedMeasure> {
  const key = process.env.PAGESPEED_API_KEY?.trim()
  const started = Date.now()
  const scores: number[] = []
  const lcps: number[] = []
  const ttfbs: number[] = []
  let lastError: string | null = null
  for (let i = 0; i < PSI_RUNS; i++) {
    if (Date.now() - started > PSI_BUDGET_MS - PSI_RUN_TIMEOUT_MS / 2) {
      lastError = lastError ?? 'не хватило времени на все прогоны'
      break
    }
    const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed')
    api.searchParams.set('url', url)
    api.searchParams.set('strategy', 'mobile')
    api.searchParams.set('category', 'performance')
    if (key) api.searchParams.set('key', key)
    try {
      const res = await fetch(api, { cache: 'no-store', signal: AbortSignal.timeout(PSI_RUN_TIMEOUT_MS) })
      if (!res.ok) {
        lastError = `PageSpeed HTTP ${res.status}`
        if (res.status === 429 || res.status === 403) break
        continue
      }
      const data = (await res.json()) as {
        lighthouseResult?: {
          categories?: { performance?: { score?: number | null } }
          audits?: Record<string, { numericValue?: number }>
        }
      }
      const lh = data.lighthouseResult
      const score = lh?.categories?.performance?.score
      const lcp = lh?.audits?.['largest-contentful-paint']?.numericValue
      const ttfb = lh?.audits?.['server-response-time']?.numericValue
      if (typeof score === 'number' && typeof lcp === 'number') {
        scores.push(Math.round(score * 100))
        lcps.push(Math.round(lcp))
        if (typeof ttfb === 'number') ttfbs.push(Math.round(ttfb))
      } else {
        lastError = 'PageSpeed вернул ответ без балла'
      }
    } catch (err) {
      lastError = errText(err)
    }
  }
  return {
    at: new Date().toISOString(),
    url,
    runs: scores.length,
    score: median(scores),
    lcpMs: median(lcps),
    ttfbMs: median(ttfbs),
    error: scores.length >= PSI_RUNS ? null : lastError,
  }
}

/* ------------------------------------------------------------------ draft + team note */

const DRAFT_CANDIDATES = ['INBOX.Drafts', 'Drafts', 'Draft', 'INBOX.Draft'] as const

/** The agreement as a reply draft in team@ (the team edits and sends it from webmail). */
async function appendTeamDraft(input: {
  to: string
  subject: string
  text: string
  html: string
  inReplyTo: string | null
}): Promise<string> {
  const pass = process.env.TEAM_SMTP_PASS?.trim()
  if (!pass) throw new Error('TEAM_SMTP_PASS not set')
  const composer = new MailComposer({
    from: `"Erythro.ai" <${TEAM_MAILBOX}>`,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    ...(input.inReplyTo ? { inReplyTo: input.inReplyTo, references: [input.inReplyTo] } : {}),
  })
  const raw = await composer.compile().build()
  const client = imapClient(pass)
  try {
    await client.connect()
    const boxes = await client.list()
    const paths = new Set(boxes.map((b) => b.path))
    const path =
      DRAFT_CANDIDATES.find((p) => paths.has(p)) ?? boxes.find((b) => b.specialUse === '\\Drafts')?.path ?? 'INBOX.Drafts'
    await client.append(path, raw, ['\\Draft', '\\Seen'])
    return path
  } finally {
    await closeImap(client)
  }
}

type StartRow = NurtureRow & {
  start_source: string | null
  start_reply_text: string | null
  start_message_id: string | null
  start_subject: string | null
}

async function loadStartRow(payload: Payload, id: number): Promise<StartRow | null> {
  const base = await loadRow(payload, id)
  if (!base) return null
  const res = await payload.db.drizzle.execute(sql`
    select start_source, start_reply_text, start_message_id, start_subject
    from contact_submissions where id = ${id} limit 1
  `)
  const extra = rowsOf<Pick<StartRow, 'start_source' | 'start_reply_text' | 'start_message_id' | 'start_subject'>>(res)[0]
  return extra ? { ...base, ...extra } : null
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export type PrepareResult = { id: number; action: string; reason?: string }

/** Measurement + draft + team note for one «start» (claimed first: one run per lead). */
export async function prepareStartAgreement(payload: Payload, id: number): Promise<PrepareResult> {
  const claim = await payload.db.drizzle.execute(sql`
    update contact_submissions set start_draft_at = now()
    where id = ${id} and start_said_at is not null and start_draft_at is null
    returning id
  `)
  if (!rowsOf(claim).length) return { id, action: 'skip', reason: 'already_prepared' }

  const row = await loadStartRow(payload, id)
  if (!row) return { id, action: 'skip', reason: 'not_found' }
  const locale = rowLocale(row)
  const audit = auditDataOf(row)
  const offer = pickNurtureOffer(audit)
  const deal = nurtureLetterOneDeal(audit.pillars, offer)
  const orderId = formatSubmissionTicketId('audit', id) || `#${id}`
  const problems: string[] = []

  let speed: StartSpeedMeasure | null = null
  if (startCoversSpeed({ ...deal, offer })) {
    const url = homeUrl(row.website)
    if (url) {
      speed = await measurePageSpeedMobile(url)
      await payload.db.drizzle.execute(sql`
        update contact_submissions set start_measure = ${JSON.stringify(speed)}::jsonb where id = ${id}
      `)
    } else {
      problems.push('нет адреса сайта для замера PageSpeed')
    }
  }

  const agreement = buildStartAgreement({
    locale,
    site: audit.site,
    sprint: deal.sprint,
    job: deal.job,
    offer,
    pillars: audit.pillars,
    auditAt: row.nurture_started_at,
    tracking: audit.tracking ?? null,
    speed,
    replySubject: row.start_subject,
    nowIso: new Date().toISOString(),
  })
  const checks = startPrecheck({
    sprint: deal.sprint,
    job: deal.job,
    offer,
    speed,
    technologies: summaryField(row.audit_summary, 'detectedTechnologies'),
  })

  const email = row.email?.trim() || ''
  let draftWhere: string | null = null
  if (email) {
    try {
      draftWhere = await appendTeamDraft({
        to: email,
        subject: agreement.subject,
        text: agreement.text,
        html: agreement.html,
        inReplyTo: row.start_message_id,
      })
    } catch (err) {
      problems.push(`черновик в team@ не сохранился: ${errText(err)}`)
    }
  } else {
    problems.push('у заявки нет почты — отправьте текст в WhatsApp')
  }

  await notifyTeamStart({
    id,
    orderId,
    site: audit.site,
    email,
    locale,
    source: row.start_source === 'manual' ? 'manual' : 'email',
    words: row.start_reply_text,
    scope: agreement.scope,
    speed,
    checks: [...problems, ...checks],
    draftWhere,
    agreementText: agreement.text,
    subject: agreement.subject,
  })
  return { id, action: 'prepared', ...(problems.length ? { reason: problems.join('; ') } : {}) }
}

async function notifyTeamStart(input: {
  id: number
  orderId: string
  site: string
  email: string
  locale: string
  source: 'email' | 'manual'
  words: string | null
  scope: string
  speed: StartSpeedMeasure | null
  checks: string[]
  draftWhere: string | null
  agreementText: string
  subject: string
}): Promise<void> {
  const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${input.id}`
  const said =
    input.source === 'manual'
      ? 'Статус «Сказал «начинаем»» выставлен вручную (ответ в WhatsApp).'
      : `Клиент ответил «начинаем» на письмо 1${input.words ? `: «${input.words.slice(0, 400)}»` : '.'}`
  const speedLine = input.speed
    ? input.speed.score != null
      ? `Замер «до» (PageSpeed, телефон, ${input.speed.url}): медиана ${input.speed.runs} прогонов — балл ${input.speed.score}, LCP ${((input.speed.lcpMs ?? 0) / 1000).toFixed(1)} с${input.speed.ttfbMs != null ? `, ответ сервера ${(input.speed.ttfbMs / 1000).toFixed(1)} с` : ''}.`
      : `Замер «до» не получился: ${input.speed.error ?? 'нет данных'}.`
    : null
  const draftLine = input.draftWhere
    ? `Черновик ответа клиенту лежит в team@ → ${input.draftWhere} («${input.subject}»), ответом на его письмо. Проверьте цифры и отправьте. После отправки поставьте статус «Offer sent» — через 7 дней тишины уйдёт письмо с баннерами.`
    : 'Черновик в почту не попал — текст соглашения ниже, отправьте его сами (почта или WhatsApp).'
  const paras = [
    `${input.orderId} (${input.site}, ${input.email || 'без почты'}, язык ${input.locale}). ${said}`,
    `Соглашение: ${input.scope}. Оплата только после результата.`,
    ...(speedLine ? [speedLine] : []),
    ...(input.checks.length ? [`Проверьте до отправки:\n${input.checks.map((c) => `— ${c}`).join('\n')}`] : []),
    draftLine,
    `Админка: ${admin}`,
    `Текст соглашения (для WhatsApp — скопируйте):\n\n${input.agreementText}`,
  ]
  const text = paras.join('\n\n')
  const html = paras
    .map((p) => `<p style="margin:0 0 12px;font-family:Arial,sans-serif;white-space:pre-wrap;">${escapeHtml(p)}</p>`)
    .join('')
  try {
    await sendViaTeamSmtp(
      TEAM_MAILBOX,
      { subject: `🟢 «Начинаем» ${input.orderId}: ${input.site} — соглашение готово к отправке`, text, html },
      { fromName: 'Erythro.ai funnel', mailer: 'Erythro.ai start reply' },
    )
  } catch (err) {
    console.error('[startReply] team note failed id=', input.id, errText(err))
  }
}

/* ------------------------------------------------------------------ cron entry */

/** One agreement per run: the PageSpeed median takes up to ~3.5 minutes. */
const PREPARE_PER_RUN = 1

export async function runStartReplies(): Promise<{
  enabled: boolean
  watched: WatchResult[] | null
  prepared: PrepareResult[]
}> {
  if (!isAuditNurtureEnabled()) return { enabled: false, watched: [], prepared: [] }
  const payload = await getPayload({ config })
  const watched = await watchClientReplies(payload)
  const res = await payload.db.drizzle.execute(sql`
    select id from contact_submissions
    where start_said_at is not null and start_draft_at is null
    order by start_said_at
    limit ${PREPARE_PER_RUN}
  `)
  const prepared: PrepareResult[] = []
  for (const row of rowsOf<{ id: number }>(res)) {
    try {
      prepared.push(await prepareStartAgreement(payload, Number(row.id)))
    } catch (err) {
      // Claimed but not finished: it is not retried, so the team must know.
      console.error('[startReply] prepare failed id=', row.id, errText(err))
      prepared.push({ id: Number(row.id), action: 'error', reason: errText(err) })
      const orderId = formatSubmissionTicketId('audit', Number(row.id)) || `#${row.id}`
      const admin = `${resolveSiteUrl()}${serverAdminRoute()}/collections/contact-submissions/${row.id}`
      const text = `${orderId}: клиент сказал «начинаем», но соглашение подготовить не получилось (${errText(err)}). Сделайте замер «до» и соглашение вручную (docs/reports/quick-wins-pricing-2026-12.md).\n\nАдминка: ${admin}`
      await sendViaTeamSmtp(
        TEAM_MAILBOX,
        { subject: `🟢 «Начинаем» ${orderId} — соглашение не подготовлено, нужно вручную`, text, html: `<p style="white-space:pre-wrap;font-family:Arial,sans-serif;">${escapeHtml(text)}</p>` },
        { fromName: 'Erythro.ai funnel', mailer: 'Erythro.ai start reply' },
      ).catch((e) => console.error('[startReply] fallback note failed:', errText(e)))
    }
  }
  return { enabled: true, watched, prepared }
}
