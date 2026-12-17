/**
 * Team email when SerpApi searches run low or out (search visibility block,
 * docs/architecture/audit-search-visibility-plan.md §12).
 *
 * The audit never skips the block because of the quota: Java records
 * `search_visibility.quota`, this module emails team@ so the owner switches
 * SerpApi to a paid plan.
 *
 *   - left < SEARCH_VISIBILITY_ALERT_BELOW (default 60) → "⚠️ осталось N", at most once a day,
 *     plus at once when the level drops (below 60 → below 20 → 0);
 *   - searches ran out (status QUOTA_EXHAUSTED) → "🛑" every time for paid tiers
 *     (the report went out without the block — rebuild after top-up), once a day for Free.
 *
 * Plus `maybeSendSearchBlockFailureAlert`: the block failed (status ERROR — e.g. Gemini timed out
 * on every retry, AUD-297) or was skipped for a broken setup (no key). The client report just
 * leaves the block out, so the team learns about it only from this email.
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import nodemailer from 'nodemailer'
import { formatAuditOrderId } from './pdfFilename.js'

const MAILBOX = 'order@erythro.ai'
const DEFAULT_TO = 'team@erythro.ai'
const LEVELS = { ok: 0, below: 1, below20: 2, zero: 3 }

function stateFile() {
  const dir = process.env.SEARCH_VISIBILITY_CACHE_DIR?.trim()
    || path.join(process.env.QA_AUDITOR_DIR?.trim() || '/app/QA_Auditor', 'serp-cache')
  return path.join(dir, 'alert-state.json')
}

async function readState() {
  try {
    return JSON.parse(await fs.readFile(stateFile(), 'utf8'))
  } catch {
    return {}
  }
}

async function writeState(state) {
  try {
    await fs.mkdir(path.dirname(stateFile()), { recursive: true })
    await fs.writeFile(stateFile(), JSON.stringify(state))
  } catch (err) {
    console.warn('[serp-alert] state not saved:', err?.message || err)
  }
}

/** Calendar day in Israel — one reminder per local day. */
function today() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' })
}

/**
 * Decide whether to email. Pure — exported for tests.
 * @param {{ status?: string, tier?: string, quota?: { searches_left?: number, searches_left_after_est?: number, alert_below?: number } }} sv
 * @param {{ day?: string, level?: string }} state
 * @param {string} day
 */
export function decideSerpAlert(sv, state, day) {
  if (!sv || typeof sv !== 'object') return null
  const paid = sv.tier === 'DIAGNOSTIC' || sv.tier === 'PRO'
  if (sv.status === 'QUOTA_EXHAUSTED') {
    if (!paid && state.day === day && state.level === 'zero') return null
    return { level: 'zero', exhausted: true, left: 0 }
  }
  const q = sv.quota || {}
  const left = Number.isFinite(q.searches_left_after_est) ? q.searches_left_after_est : q.searches_left
  if (!Number.isFinite(left)) return null
  const below = Number.isFinite(q.alert_below) ? q.alert_below : 60
  if (left >= below) return null
  const level = left <= 0 ? 'zero' : left < 20 ? 'below20' : 'below'
  const sameDay = state.day === day
  const worse = (LEVELS[level] || 0) > (LEVELS[state.level] || 0)
  if (sameDay && !worse) return null
  return { level, exhausted: false, left }
}

/**
 * @param {{ searchVisibility?: object, orderId?: string|number, targetUrl?: string, planSlug?: string }} input
 */
export async function maybeSendSerpQuotaAlert(input) {
  const sv = input.searchVisibility
  const day = today()
  const state = await readState()
  const decision = decideSerpAlert(sv, state, day)
  if (!decision) return { sent: false, reason: 'not needed' }

  const to = process.env.SEARCH_VISIBILITY_ALERT_TO?.trim() || DEFAULT_TO
  if (to.toLowerCase() === 'off') return { sent: false, reason: 'alerts off' }
  const pass = process.env.SMTP_PASS?.trim()
  if (!pass) return { sent: false, reason: 'SMTP_PASS not set' }

  const q = sv.quota || {}
  const orderId = input.orderId != null ? formatAuditOrderId(input.orderId) : '—'
  const head = decision.exhausted
    ? '🛑 SerpApi: поиски закончились — блок «Видимость в поиске» не собран'
    : `⚠️ SerpApi: осталось ${decision.left} поисков — пора переключить на платный тариф`
  const text = [
    head,
    '',
    `Тариф: ${q.plan || '—'} · в месяц: ${q.searches_per_month ?? '—'} · использовано в этом месяце: ${q.this_month_usage ?? '—'}`,
    `Осталось (оценка после аудита): ${decision.exhausted ? 0 : decision.left} · порог письма: ${q.alert_below ?? 60}`,
    `Аудит: ${orderId} · ${input.targetUrl || '—'} · тариф аудита ${sv.tier || input.planSlug || '—'}`,
    '',
    decision.exhausted
      ? (sv.tier === 'DIAGNOSTIC' || sv.tier === 'PRO'
        ? 'Отчёт этого платного заказа ушёл без блока. После пополнения пересобрать отчёт из админки.'
        : 'Бесплатный отчёт ушёл без блока. Аудиты продолжаются, блок вернётся после пополнения.')
      : 'Аудиты идут как обычно, блок собирается. Ключ после смены тарифа не меняется — перезапуск не нужен.',
    'Тариф: https://serpapi.com/manage-api-key',
  ].join('\n')

  await sendTeamMail({ to, pass, subject: `[audit] ${head}`, text, orderId })
  await writeState({ day, level: decision.level })
  return { sent: true, level: decision.level }
}

async function sendTeamMail({ to, pass, subject, text, orderId }) {
  const port = Number(process.env.SMTP_PORT || 465)
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST?.trim() || 'smtp.hostinger.com',
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER?.trim() || MAILBOX, pass },
  })
  await transporter.sendMail({
    from: `"Erythro.ai audit agent" <${MAILBOX}>`,
    to,
    subject,
    text,
    envelope: { from: MAILBOX, to: [to] },
    headers: { 'Auto-Submitted': 'auto-generated', 'X-Erythro-Audit-Order-Id': orderId },
  })
}

/** Planned skips that need no email: switched off, a bad URL, quota (has its own alert). */
const QUIET_SKIP_REASONS = ['bad target url']

/**
 * Whether the block failed in a way the team must hear about. Pure — exported for tests.
 * @param {{ status?: string, reason?: string|null } | null | undefined} sv
 * @returns {{ reason: string } | null}
 */
export function decideBlockFailureAlert(sv) {
  if (!sv || typeof sv !== 'object') return null
  const status = String(sv.status || '').toUpperCase()
  const reason = String(sv.reason || '').trim()
  if (status === 'ERROR') return { reason: reason || 'unknown error' }
  if (status === 'SKIPPED' && !QUIET_SKIP_REASONS.includes(reason)) return { reason: reason || 'skipped' }
  return null
}

/**
 * Team email when the search visibility block is missing from a report for a technical reason.
 * Every such audit gets its own email: each one is a report that went out without the block.
 * @param {{ searchVisibility?: object, orderId?: string|number, targetUrl?: string, planSlug?: string }} input
 */
export async function maybeSendSearchBlockFailureAlert(input) {
  const sv = input.searchVisibility
  const decision = decideBlockFailureAlert(sv)
  if (!decision) return { sent: false, reason: 'not needed' }

  const to = process.env.SEARCH_VISIBILITY_ALERT_TO?.trim() || DEFAULT_TO
  if (to.toLowerCase() === 'off') return { sent: false, reason: 'alerts off' }
  const pass = process.env.SMTP_PASS?.trim()
  if (!pass) return { sent: false, reason: 'SMTP_PASS not set' }

  const orderId = input.orderId != null ? formatAuditOrderId(input.orderId) : '—'
  const tier = sv.tier || input.planSlug || '—'
  const paid = sv.tier === 'DIAGNOSTIC' || sv.tier === 'PRO'
  const head = `⚠️ Блок «Видимость в Google» не собран — ${orderId}`
  const text = [
    head,
    '',
    `Аудит: ${orderId} · ${input.targetUrl || '—'} · тариф аудита ${tier}`,
    `Причина: ${decision.reason}`,
    `Статус блока: ${sv.status || '—'}`,
    '',
    'Клиент ничего не видит: отчёт ушёл без этого блока, письмо 1 — без строки про выдачу Google.',
    paid
      ? 'Платный заказ: проверить выдачу вручную (scripts/search-visibility-check.mjs) и пересобрать отчёт из админки.'
      : 'Если клиент важен — проверить выдачу вручную: scripts/search-visibility-check.mjs.',
    'Подробности: search_visibility.query_generation в audit_data.json контейнера (перезаписывается следующим аудитом).',
  ].join('\n')

  await sendTeamMail({ to, pass, subject: `[audit] ${head}`, text, orderId })
  return { sent: true, reason: decision.reason }
}
