import type { CollectionConfig } from 'payload'
import { generateReportAccessToken } from '@/lib/auditReportAccess'
import { CONTACT_SUBMISSION_SOURCES } from '@/lib/contactSubmissionSources'
import { after } from 'next/server'
import { applyLeadStatusChange, finalLetterJustScheduled, LEAD_STATUS_OPTIONS } from '@/lib/leadStatus'

const auditOnly = (_: unknown, siblingData: { source?: string | null }) =>
  siblingData?.source === 'audit'

const orderOrAudit = (_: unknown, siblingData: { source?: string | null }) =>
  siblingData?.source === 'audit' || siblingData?.source === 'order'

export const ContactSubmissions: CollectionConfig = {
  slug: 'contact-submissions',
  labels: { singular: 'Submission', plural: 'Submissions' },
  admin: {
    useAsTitle: 'name',
    /**
     * Keep routes reachable for filtered sidebar links (Solution / AI Audit / Contact).
     * `hidden: true` 404s those URLs — Payload drops the collection from visibleEntities.
     * `group: false` hides only the unfiltered entry from the default nav / dashboard.
     */
    group: false,
    defaultColumns: [
      'open',
      'name',
      'email',
      'planSlug',
      'website',
      'auditStatus',
      'leadStatus',
      'proOfferStatus',
      'createdAt',
    ],
    listSearchableFields: ['name', 'email', 'website', 'planSlug', 'ip'],
    description:
      'Click Open or the name to view the full order / inquiry. Use sidebar filters: Solution Orders, AI Audit Orders, Contact Inquiries.',
  },
  // Submissions are created server-side via the local API in /api/contact
  // (which overrides access), so public REST create is disabled to prevent spam.
  // Staff / worker may update audit pipeline fields after the lab run.
  access: {
    create: () => false,
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  hooks: {
    /**
     * List/find pulls every column by default — `htmlResult` is ~80–200KB per row and
     * dominates Shared Pooler egress. Exclude it unless the caller opted into an include-style
     * `select` (or findByID for the admin detail / rare CMS fallback).
     */
    beforeOperation: [
      ({ args, operation }) => {
        if (operation !== 'find' && operation !== 'read') return args
        const select = (args as { select?: Record<string, unknown> } | undefined)?.select
        if (select && typeof select === 'object') {
          const isInclude = Object.values(select).some((v) => v === true)
          if (isInclude) return args
          return { ...args, select: { ...select, htmlResult: false } }
        }
        return { ...args, select: { htmlResult: false } }
      },
    ],
    beforeChange: [
      ({ data, originalDoc }) => {
        const source = (data?.source ?? originalDoc?.source) as string | undefined
        const fromData =
          typeof data?.reportAccessToken === 'string' ? data.reportAccessToken.trim() : ''
        const fromDoc =
          typeof originalDoc?.reportAccessToken === 'string'
            ? originalDoc.reportAccessToken.trim()
            : ''
        if (source === 'audit' && !fromData && !fromDoc) {
          return { ...data, reportAccessToken: generateReportAccessToken() }
        }
        return data
      },
      // Lead status picked by hand: stamp the time, schedule / cancel the final letter,
      // stop a running series (src/lib/leadStatus.ts).
      ({ data, originalDoc }) => applyLeadStatusChange(data, originalDoc),
    ],
    afterChange: [
      ({ doc, previousDoc }) => {
        if (!finalLetterJustScheduled(doc, previousDoc)) return doc
        // The «make banners» task must not hold the admin save, but a bare fire-and-forget
        // gets frozen by Vercel after the response: the SMTP socket times out on thaw and the
        // 465→587 fallback sends a second copy. `after()` keeps the function alive until sent.
        const task = () =>
          import('@/lib/auditNurture')
            .then((m) => m.notifyFinalLetterScheduled(doc))
            .catch((err) =>
              console.error('[ContactSubmissions] final letter task failed:', err instanceof Error ? err.message : err),
            )
        try {
          after(task)
        } catch {
          // Outside a request (scripts / local API): no `after` scope.
          void task()
        }
        return doc
      },
    ],
  },
  fields: [
    {
      name: 'open',
      type: 'ui',
      admin: {
        disableListFilter: true,
        components: {
          Field: '/components/admin/SubmissionOpenCell#SubmissionOpenField',
          Cell: '/components/admin/SubmissionOpenCell#SubmissionOpenCell',
        },
      },
    },
    {
      name: 'submissionDetail',
      type: 'ui',
      admin: {
        disableListColumn: true,
        disableListFilter: true,
        components: {
          Field: '/components/admin/SubmissionDetail#SubmissionDetail',
        },
      },
    },
    {
      name: 'auditActions',
      type: 'ui',
      admin: {
        condition: auditOnly,
        disableListColumn: true,
        disableListFilter: true,
        components: {
          Field: '/components/admin/AuditActions#AuditActions',
        },
      },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Contact',
          fields: [
            {
              name: 'name',
              type: 'text',
              // Optional for free AI audit (email + website only).
              required: false,
              admin: {
                readOnly: true,
                components: { Cell: '/components/admin/SubmissionNameCell#SubmissionNameCell' },
              },
            },
            {
              name: 'email',
              type: 'email',
              required: true,
              admin: {
                readOnly: true,
                components: { Cell: '/components/admin/CompactTextCell#CompactTextCell' },
              },
            },
            { name: 'phone', type: 'text', admin: { readOnly: true } },
            {
              name: 'message',
              type: 'textarea',
              required: true,
              admin: { readOnly: true, rows: 12 },
            },
            {
              name: 'source',
              type: 'select',
              defaultValue: 'contact',
              options: CONTACT_SUBMISSION_SOURCES.map((s) => ({
                label: s.navLabel,
                value: s.id,
              })),
              admin: {
                description: 'Intake channel (set by the site form; do not change manually)',
                readOnly: true,
                components: {
                  Cell: '/components/admin/SourceBadgeCell#SourceBadgeCell',
                },
              },
            },
            {
              name: 'leadChannel',
              type: 'select',
              defaultValue: 'organic',
              options: [
                { label: 'Organic', value: 'organic' },
                { label: 'Meta ads LP', value: 'meta_ads' },
                { label: 'Leak calculator LP', value: 'leak_calc' },
              ],
              admin: {
                description:
                  'Traffic: organic=/audit; meta_ads=audit-*.erythro.ai; leak_calc=leak-*.erythro.ai',
                condition: auditOnly,
                readOnly: true,
              },
            },
            {
              name: 'locale',
              type: 'text',
              admin: { description: 'Site language the visitor used', readOnly: true },
            },
            {
              name: 'ip',
              type: 'text',
              admin: {
                description: 'Client IP address at intake time',
                readOnly: true,
                components: { Cell: '/components/admin/CompactTextCell#CompactTextCell' },
              },
            },
            {
              type: 'collapsible',
              label: 'Traffic source',
              // Sent by the form itself (src/lib/leadAttribution.ts) — no cookies, independent of the banner.
              fields: [
                { name: 'utmSource', type: 'text', admin: { description: 'utm_source of the link (lower case)', readOnly: true } },
                { name: 'utmMedium', type: 'text', admin: { readOnly: true } },
                { name: 'utmCampaign', type: 'text', admin: { readOnly: true } },
                { name: 'utmContent', type: 'text', admin: { description: 'Ad / creative', readOnly: true } },
                { name: 'utmTerm', type: 'text', admin: { readOnly: true } },
                { name: 'utmId', type: 'text', admin: { description: 'LinkedIn: ad set ID', readOnly: true } },
                { name: 'referrer', type: 'text', admin: { description: 'Website the visitor came from (host only)', readOnly: true } },
              ],
            },
          ],
        },
        {
          label: 'Order',
          fields: [
            {
              name: 'planSlug',
              type: 'text',
              admin: {
                description: 'Ordered plan slug from checkout (solutions or audit plans)',
                condition: orderOrAudit,
                readOnly: true,
                components: { Cell: '/components/admin/CompactTextCell#CompactTextCell' },
              },
            },
            {
              name: 'planTotal',
              type: 'text',
              admin: {
                description: 'Displayed order total at checkout',
                condition: orderOrAudit,
                readOnly: true,
                components: { Cell: '/components/admin/CompactTextCell#CompactTextCell' },
              },
            },
            {
              name: 'website',
              type: 'text',
              admin: {
                description: 'Audited site URL (AI Audit checkout only)',
                condition: auditOnly,
                readOnly: true,
                components: { Cell: '/components/admin/CompactTextCell#CompactTextCell' },
              },
            },
            {
              name: 'auditLanguage',
              type: 'select',
              options: [
                { label: 'English', value: 'en' },
                { label: 'Russian', value: 'ru' },
                { label: 'Hebrew', value: 'he' },
              ],
              admin: {
                description: 'Preferred report language (AI Audit)',
                condition: auditOnly,
                readOnly: true,
              },
            },
          ],
        },
        {
          label: 'Payment',
          fields: [
            {
              name: 'paymentStatus',
              type: 'select',
              defaultValue: 'none',
              options: [
                { label: 'None', value: 'none' },
                { label: 'Pending', value: 'pending' },
                { label: 'Paid', value: 'paid' },
                { label: 'Failed', value: 'failed' },
                { label: 'Refunded', value: 'refunded' },
              ],
              admin: {
                description: 'Payment status from the Grow gateway',
                condition: orderOrAudit,
                position: 'sidebar',
              },
            },
            {
              name: 'paymentTransactionId',
              type: 'text',
              admin: {
                description: 'Grow process ref, then transaction id after payment',
                condition: orderOrAudit,
                readOnly: true,
              },
            },
            {
              name: 'paymentProvider',
              type: 'select',
              options: [
                { label: 'Grow', value: 'grow' },
                { label: 'PayPlus', value: 'payplus' },
              ],
              admin: {
                description: 'Payment gateway provider',
                condition: orderOrAudit,
                readOnly: true,
              },
            },
            {
              name: 'paymentAmount',
              type: 'number',
              admin: {
                description: 'Payment amount in ILS',
                condition: orderOrAudit,
                readOnly: true,
              },
            },
          ],
        },
        {
          label: 'Audit pipeline',
          fields: [
            {
              name: 'auditStatus',
              type: 'select',
              defaultValue: 'new',
              options: [
                { label: 'New', value: 'new' },
                { label: 'In progress', value: 'in_progress' },
                { label: 'Report sent', value: 'report_sent' },
                { label: 'Failed', value: 'failed' },
              ],
              admin: {
                description:
                  'Pipeline: new → in_progress → report_sent; failed after max retries (manual review)',
                condition: auditOnly,
                components: {
                  Cell: '/components/admin/AuditStatusCell#AuditStatusCell',
                },
              },
            },
            {
              name: 'auditScore',
              type: 'number',
              min: 0,
              max: 100,
              admin: {
                description: 'Final audit score (0–100)',
                condition: auditOnly,
                readOnly: true,
                components: { Cell: '/components/admin/CompactNumberCell#CompactNumberCell' },
              },
            },
            {
              name: 'auditSummary',
              type: 'json',
              admin: {
                description: 'Structured LLM findings (JSON)',
                condition: auditOnly,
                readOnly: true,
              },
            },
            {
              name: 'reportUrl',
              type: 'text',
              admin: {
                description: 'PDF / HTML object URL in Cloudflare R2',
                condition: auditOnly,
                readOnly: true,
              },
            },
            {
              name: 'reportAccessToken',
              type: 'text',
              admin: {
                description:
                  'Unguessable token for /audit/report/[id]?k=… (required; do not share without the link)',
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'htmlResult',
              type: 'textarea',
              admin: {
                description:
                  'Legacy inline HTML (usually empty). Canonical report lives in R2 via auditSummary.storageKey — open the report link. Collapsed by default.',
                condition: auditOnly,
                readOnly: true,
                rows: 8,
                components: {
                  Field: '/components/admin/HtmlResultField#HtmlResultField',
                },
              },
            },
            {
              name: 'retryCount',
              type: 'number',
              defaultValue: 0,
              min: 0,
              admin: {
                description: 'Auto-restart attempts (n8n reconciliation)',
                condition: auditOnly,
                position: 'sidebar',
              },
            },
            {
              name: 'errorLast',
              type: 'textarea',
              admin: {
                description: 'Last worker error (no Telegram in MVP — inspect in admin)',
                condition: auditOnly,
                readOnly: true,
                rows: 6,
              },
            },
            {
              name: 'proOfferStatus',
              type: 'select',
              defaultValue: 'none',
              options: [
                { label: 'None', value: 'none' },
                { label: 'Scheduled', value: 'scheduled' },
                { label: 'Sent', value: 'sent' },
                { label: 'Nudge sent', value: 'nudge_sent' },
                { label: 'Reminder sent', value: 'reminder_sent' },
                { label: 'Skipped', value: 'skipped' },
              ],
              admin: {
                description:
                  'Free→Pro: scheduled (+15m) → sent → nudge_sent (−24h) → reminder_sent (72h). Paid Pro/Diagnostic: scheduled (+15m) → reminder_sent (dev offer). Or skipped.',
                condition: auditOnly,
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferDueAt',
              type: 'date',
              admin: {
                description: 'First commercial email due (report_sent + 15 min; free Pro or paid development)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferSentAt',
              type: 'date',
              admin: {
                description: 'When the first Pro promo email was sent',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferExpiresAt',
              type: 'date',
              admin: {
                description: 'Promo ends (sent + 72h) — ₪390 ads special',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferNudgeDueAt',
              type: 'date',
              admin: {
                description: '24h-left Pro urgency email due (expires − 24h)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferNudgeSentAt',
              type: 'date',
              admin: {
                description: 'When the 24h-left nudge email was sent',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferReminderDueAt',
              type: 'date',
              admin: {
                description: 'Development offer due (promo expiry / +72h)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferReminderSentAt',
              type: 'date',
              admin: {
                description: 'When the development offer was sent (+72h free funnel or +15m after paid audit)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'proOfferLockAt',
              type: 'date',
              admin: {
                description:
                  'Send lock: set while a team@ commercial email is being sent (stale after 10 min). Written only via SQL.',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'mailOptOut',
              type: 'checkbox',
              admin: {
                description:
                  'Audit form: «Don’t email me tips and offers» was ticked. The report is still sent; the follow-up series is not.',
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'mailNoticeVersion',
              type: 'text',
              admin: {
                description: 'Version of the opt-out text shown in the form (consent record).',
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'leadStatus',
              type: 'select',
              options: LEAD_STATUS_OPTIONS,
              admin: {
                description:
                  'Set by hand. «Offer sent» after you answered the client: if they stay silent 7 days, the final letter (gift banners) goes out; if they write again, it becomes «In dialogue». Any status but «New» stops the series.',
                condition: auditOnly,
                position: 'sidebar',
              },
            },
            {
              name: 'leadStatusAt',
              type: 'date',
              admin: {
                description: 'When the status last changed',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'partnerFit',
              type: 'checkbox',
              admin: {
                description:
                  'Colleague / possible partner (marketer, web studio, AI trainer). Letter 5 adds the partnership offer: reports under their brand.',
                condition: auditOnly,
                position: 'sidebar',
              },
            },
            {
              name: 'finalLetterDueAt',
              type: 'date',
              admin: {
                description: 'Letter 5 planned after «Offer sent» (empty = not planned)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'finalLetterAt',
              type: 'date',
              admin: {
                description: 'Letter 5 sent (by email or handed to the team for WhatsApp)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'finalLetterChannel',
              type: 'select',
              options: [
                { label: 'Email', value: 'email' },
                { label: 'WhatsApp (sent by the team)', value: 'whatsapp' },
              ],
              admin: {
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureStep',
              type: 'number',
              min: 0,
              max: 5,
              admin: {
                description:
                  'Free audit follow-up series: last email sent (0 = scheduled, nothing sent yet; 5 = finished). docs/architecture/audit-nurture-funnel.md',
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureNextAt',
              type: 'date',
              admin: {
                description: 'Next follow-up email due (empty = series stopped or finished)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureStartedAt',
              type: 'date',
              admin: {
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureLastSentAt',
              type: 'date',
              admin: {
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureStopReason',
              type: 'select',
              options: [
                { label: 'Stopped by team (contacted)', value: 'manual' },
                { label: 'Client replied', value: 'replied' },
                { label: 'Client clicked “review”', value: 'clicked' },
                { label: 'Ordered a paid audit', value: 'ordered' },
                { label: 'New inquiry from this email', value: 'new_lead' },
                { label: 'Unsubscribed / opted out', value: 'unsubscribed' },
                { label: 'Series finished', value: 'finished' },
                { label: 'Not eligible', value: 'skipped' },
              ],
              admin: {
                description:
                  'Set «Stopped by team» to stop the follow-up series for this client (e.g. you already talked).',
                condition: auditOnly,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureStoppedAt',
              type: 'date',
              admin: {
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'nurtureLockAt',
              type: 'date',
              admin: {
                description: 'Send lock for the follow-up series (stale after 10 min). Written only via SQL.',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            // «Start» answer to letter 1 (docs/architecture/audit-nurture-funnel.md §16). Written via SQL
            // and by the lead status hook; the team only reads them.
            {
              name: 'startSaidAt',
              type: 'date',
              admin: {
                description:
                  'Client said «start»: email reply recognised, or status «Said start» set by hand (after WhatsApp). The «before» measurement and the agreement draft follow within minutes.',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'startSource',
              type: 'select',
              options: [
                { label: 'Email reply', value: 'email' },
                { label: 'Set by hand', value: 'manual' },
              ],
              admin: { condition: auditOnly, readOnly: true, position: 'sidebar' },
            },
            {
              name: 'startReplyText',
              type: 'textarea',
              admin: {
                description: 'What the client wrote (their own words, quote cut)',
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            { name: 'startMessageId', type: 'text', admin: { hidden: true } },
            { name: 'startSubject', type: 'text', admin: { hidden: true } },
            {
              name: 'startDraftAt',
              type: 'date',
              admin: {
                description: 'Agreement draft put into team@ Drafts (and the team note sent)',
                condition: auditOnly,
                date: { pickerAppearance: 'dayAndTime' },
                readOnly: true,
                position: 'sidebar',
              },
            },
            {
              name: 'startMeasure',
              type: 'json',
              admin: {
                description: '«Before» measurement: median of 5 PageSpeed runs on mobile',
                condition: auditOnly,
                readOnly: true,
                position: 'sidebar',
              },
            },
            { name: 'replyScanAt', type: 'date', admin: { hidden: true } },
          ],
        },
      ],
    },
  ],
}
