/**
 * Opt-out checkbox of the free audit form (ai-audit-{locale} landing).
 * Unticked by default: after the report the client gets the follow-up series
 * (docs/architecture/audit-nurture-funnel.md §5а). Ticked → report only.
 * Bump the version whenever the label changes — it is stored on the submission as the consent record.
 */
export const MAIL_OPT_OUT_NOTICE_VERSION = '2026-12-06'

export const mailOptOutLabel: Record<'en' | 'ru' | 'he', string> = {
  en: 'Don’t email me tips and offers',
  ru: 'Не присылать советы и предложения на email',
  he: 'לא לשלוח לי טיפים והצעות במייל',
}
