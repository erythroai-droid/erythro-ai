/**
 * Company signature for client emails: the free-audit follow-up series
 * (`auditNurtureCopy.ts`) and the team@ commercial letters (`auditProOffer.ts`).
 *
 *   Vadym
 *   Erythro.ai — Eilat, Israel
 *   Design & branding · Motion design · High-speed websites · …
 *   erythro.ai · WhatsApp +972 50-530-8305
 *   LinkedIn · Facebook · Instagram · YouTube
 *
 * Pure module (no DB / SMTP). The report email («письмо №0») sends the worker:
 * its copy is `services/audit-agent/src/mailSignature.js` — change both files together.
 */

export type MailSignatureLocale = 'en' | 'ru' | 'he'
export type MailSignatureLink = { href: string; label: string }
/** A run of text (`\n` = line break) or a link. */
export type MailSignaturePart = string | MailSignatureLink

export type MailSignatureOptions = {
  whatsappHref?: string
  /** `false` — without the LinkedIn … YouTube line (letter 1 of the follow-up series). Default: shown. */
  social?: boolean
}

export const MAIL_SIGNATURE_WHATSAPP_DISPLAY = '+972 50-530-8305'
export const MAIL_SIGNATURE_WHATSAPP_URL = 'https://wa.me/972505308305'

/** Company profiles, same order in every language. */
export const MAIL_SIGNATURE_SOCIAL_LINKS: readonly MailSignatureLink[] = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/erythro-ai' },
  { label: 'Facebook', href: 'https://www.facebook.com/erythro.ai' },
  { label: 'Instagram', href: 'https://www.instagram.com/erythro.ai/' },
  { label: 'YouTube', href: 'https://www.youtube.com/@ErythroAi' },
]

/** Plain-text stand-in for the rule above the signature. */
export const MAIL_SIGNATURE_RULE_TEXT = '————————————————'

const SITE_URL: Record<MailSignatureLocale, string> = {
  en: 'https://erythro.ai',
  ru: 'https://erythro.ai/ru',
  he: 'https://erythro.ai/he',
}

export const MAIL_SIGNER_NAME: Record<MailSignatureLocale, string> = {
  en: 'Vadym',
  ru: 'Вадим',
  he: 'ודים',
}

const COPY: Record<MailSignatureLocale, { location: string; services: string }> = {
  ru: {
    location: 'Израиль, Эйлат',
    services:
      'Дизайн и брендинг · Motion-дизайн · Высокоскоростные сайты · Видимость в Google и AI-поиске · AI-автоматизация',
  },
  en: {
    location: 'Eilat, Israel',
    services:
      'Design & branding · Motion design · High-speed websites · Google & AI search visibility · AI automation',
  },
  he: {
    location: 'אילת, ישראל',
    services: 'עיצוב ומיתוג · מושן דיזיין · אתרים מהירים במיוחד · נראות בגוגל ובחיפוש AI · אוטומציה עם AI',
  },
}

/** Hebrew: isolate an LTR run so bidi keeps it in one piece (U+2066 … U+2069). */
const ltr = (value: string) => `⁦${value}⁩`

/**
 * Signature as text runs and links. `whatsappHref` — the WhatsApp link
 * (a tracked `/api/mail/go` link in the follow-up series; plain `wa.me` by default).
 */
export function mailSignatureParts(
  locale: MailSignatureLocale,
  opts: MailSignatureOptions = {},
): MailSignaturePart[] {
  const c = COPY[locale]
  // One link «WhatsApp +972…», isolated as LTR in Hebrew so the number stays next to the label.
  const waLabel = `WhatsApp ${MAIL_SIGNATURE_WHATSAPP_DISPLAY}`
  const parts: MailSignaturePart[] = [
    `${MAIL_SIGNER_NAME[locale]}\nErythro.ai — ${c.location}\n${c.services}\n`,
    { href: SITE_URL[locale], label: 'erythro.ai' },
    ' · ',
    { href: opts.whatsappHref ?? MAIL_SIGNATURE_WHATSAPP_URL, label: locale === 'he' ? ltr(waLabel) : waLabel },
  ]
  if (opts.social === false) return parts
  parts.push('\n')
  MAIL_SIGNATURE_SOCIAL_LINKS.forEach((link, i) => {
    if (i > 0) parts.push(' · ')
    parts.push({ ...link })
  })
  return parts
}

/** Plain-text signature with the rule line on top; links as «label (href)». */
export function mailSignatureText(
  locale: MailSignatureLocale,
  opts: MailSignatureOptions = {},
): string {
  const body = mailSignatureParts(locale, opts)
    .map((part) => (typeof part === 'string' ? part : `${part.label} (${part.href})`))
    .join('')
  return `${MAIL_SIGNATURE_RULE_TEXT}\n${body}`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * HTML signature: a muted 13px paragraph with a thin rule above it.
 */
export function mailSignatureHtml(
  locale: MailSignatureLocale,
  opts: MailSignatureOptions = {},
): string {
  const rtl = locale === 'he'
  const dir = rtl ? 'rtl' : 'ltr'
  const align = rtl ? 'right' : 'left'
  const linkStyle = 'color:#555555;text-decoration:underline;'
  const inner = mailSignatureParts(locale, opts)
    .map((part) =>
      typeof part === 'string'
        ? escapeHtml(part).replace(/\n/g, '<br>')
        : `<a href="${escapeHtml(part.href)}" style="${linkStyle}">${escapeHtml(part.label)}</a>`,
    )
    .join('')
  const style = `margin:22px 0 14px;padding-top:14px;border-top:1px solid #dddddd;direction:${dir};text-align:${align};font-size:13px;line-height:1.5;color:#555555;`
  return `<p dir="${dir}" style="${style}">${inner}</p>`
}
