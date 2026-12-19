/**
 * «Client unsubscribed» note to team@ (footer link, one-click in the mail client, form checkbox).
 * Callers send it only for a NEW address in `mail_unsubscribes` (`already === false`), so repeated
 * clicks and mail-client retries give one note. Best-effort: never throws.
 */
import { getPayload } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import config from '@payload-config'
import { serverAdminRoute } from '@/lib/adminRoute'
import { resolveSiteUrl, rowsOf } from '@/lib/auditNurture'
import { sendViaTeamSmtp, TEAM_MAILBOX } from '@/lib/auditProOffer'
import { isLeadStatus, LEAD_STATUS_OPTIONS } from '@/lib/leadStatus'
import { normalizeMailEmail } from '@/lib/mailUnsubscribe'
import { formatSubmissionTicketId } from '@/lib/submissionTicket'

export type UnsubscribedLead = {
  id: number
  website: string | null
  nurture_step: number | null
  lead_status: string | null
  final_letter_due_at: string | null
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** `source` of `recordMailUnsubscribe`; it can come from the request, so unknown values are not echoed. */
function howText(source: string): string {
  if (source === 'audit_form') return 'галочка «не присылать» в форме заявки на аудит'
  if (source === 'nurture') return 'кнопка «Отписаться» в почтовой программе'
  return 'ссылка «Отписаться» в письме'
}

export function buildUnsubscribeNotice(input: {
  email: string
  source: string
  lead: UnsubscribedLead | null
  siteUrl: string
  adminRoute: string
}): { subject: string; text: string; html: string } {
  const { email, lead } = input
  const orderId = lead ? formatSubmissionTicketId('audit', lead.id) || `#${lead.id}` : null
  const site = lead?.website?.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || null
  const status = isLeadStatus(lead?.lead_status)
    ? LEAD_STATUS_OPTIONS.find((o) => o.value === lead?.lead_status)?.label
    : null
  const dueMs = lead?.final_letter_due_at ? new Date(lead.final_letter_due_at).getTime() : NaN
  const giftDue =
    lead?.lead_status === 'offer_sent' && Number.isFinite(dueMs)
      ? new Date(dueMs).toLocaleString('ru-RU', {
          timeZone: 'Asia/Jerusalem',
          day: 'numeric',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
        })
      : null

  const paragraphs = [
    `Клиент отписался от рассылки: ${email}.`,
    lead ? `Заявка ${orderId}${site ? ` (${site})` : ''}.` : 'Заявки на аудит с этой почтой нет.',
    `Как отписался: ${howText(input.source)}.`,
    ...(lead?.nurture_step != null ? [`Писем серии получил: ${lead.nurture_step}.`] : []),
    ...(status ? [`Статус лида: ${status}.`] : []),
    'Советы по аудиту и предложения на эту почту больше не уйдут. Письма по заказам продолжат приходить.',
    ...(giftDue
      ? [
          `Внимание: подарок (баннеры) для WhatsApp всё ещё запланирован на ${giftDue} (Израиль), придёт вам на team@. Чтобы отменить, поставьте в админке статус «No emails (opted out)».`,
        ]
      : []),
    ...(lead
      ? [`Админка: ${input.siteUrl}${input.adminRoute}/collections/contact-submissions/${lead.id}`]
      : []),
  ]

  return {
    subject: `🔕 Отписка${orderId ? ` ${orderId}` : ''}: ${site || email}`,
    text: paragraphs.join('\n\n'),
    html: paragraphs
      .map((p) => `<p style="margin:0 0 12px;font-family:Arial,sans-serif;">${escapeHtml(p)}</p>`)
      .join(''),
  }
}

export async function notifyTeamUnsubscribed(input: { email: string; source: string }): Promise<void> {
  const email = normalizeMailEmail(input.email)
  if (!email) return

  let lead: UnsubscribedLead | null = null
  try {
    const payload = await getPayload({ config })
    const res = await payload.db.drizzle.execute(sql`
      select id, website, nurture_step, lead_status, final_letter_due_at
      from contact_submissions
      where lower(email) = ${email} and source = 'audit'
      order by id desc
      limit 1
    `)
    lead = rowsOf<UnsubscribedLead>(res)[0] ?? null
  } catch (err) {
    // The note is still worth sending without the lead details.
    console.warn('[unsubscribeNotice] lead lookup failed', err instanceof Error ? err.message.slice(0, 200) : err)
  }

  try {
    await sendViaTeamSmtp(
      TEAM_MAILBOX,
      buildUnsubscribeNotice({
        email,
        source: input.source,
        lead,
        siteUrl: resolveSiteUrl(),
        adminRoute: serverAdminRoute(),
      }),
      { fromName: 'Erythro.ai funnel', mailer: 'Erythro.ai audit nurture' },
    )
  } catch (err) {
    console.error('[unsubscribeNotice] send failed', err instanceof Error ? err.message.slice(0, 200) : err)
  }
}
