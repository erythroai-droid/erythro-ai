/**
 * Designed HTML shell for mailing letters (follow-up series, letters 2–3):
 * grey panel → logo and date → centred headline → white card (picture, text, button) → social icons → footer.
 * Table layout with inline styles: Gmail and Outlook drop most of modern CSS.
 * Pictures: `scripts/assets/build-mail-images.mjs` → `public/images/mail/`.
 * Pure module (no DB / SMTP).
 */
import { MAIL_SIGNATURE_SOCIAL_LINKS, type MailSignatureLocale } from '@/lib/mailSignature'

/** Absolute and fixed: a letter is opened outside the site, a preview-deployment host would break its images. */
const MAIL_IMAGE_BASE = 'https://erythro.ai/images/mail'
/** Bump after redrawing the pictures: mail clients cache them by URL. */
const MAIL_IMAGE_VERSION = 1

const PANEL = '#f3f3f3'
const CARD = '#ffffff'
const INK = '#1e1e1e'
const MUTED = '#595959'
const LINE = '#dcdcdc'
const RED = '#e52421'

const HOME_URL: Record<MailSignatureLocale, string> = {
  en: 'https://erythro.ai',
  ru: 'https://erythro.ai/ru',
  he: 'https://erythro.ai/he',
}

const DATE_LOCALE: Record<MailSignatureLocale, string> = { en: 'en-GB', ru: 'ru-RU', he: 'he-IL' }

export type MailPicture = 'search' | 'banners'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function imageUrl(name: string): string {
  return `${MAIL_IMAGE_BASE}/${name}.png?v=${MAIL_IMAGE_VERSION}`
}

const dirOf = (locale: MailSignatureLocale) => (locale === 'he' ? 'rtl' : 'ltr')
const startOf = (locale: MailSignatureLocale) => (locale === 'he' ? 'right' : 'left')
const endOf = (locale: MailSignatureLocale) => (locale === 'he' ? 'left' : 'right')
const fontOf = (locale: MailSignatureLocale) =>
  locale === 'he' ? 'Heebo,Arial,Helvetica,sans-serif' : 'Inter,Arial,Helvetica,sans-serif'

export const MAIL_DESIGN_LINK_STYLE = `color:${INK};text-decoration:underline;white-space:nowrap;`
export const MAIL_DESIGN_FOOTER_LINK_STYLE = `color:${MUTED};text-decoration:underline;`

/** Paragraph of the card; `innerHtml` is already escaped. */
export function mailDesignPara(locale: MailSignatureLocale, innerHtml: string): string {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:${INK};text-align:${startOf(locale)};">${innerHtml}</p>`
}

/** Section heading with the brand 1px line before it. */
export function mailDesignHeading(locale: MailSignatureLocale, text: string): string {
  const side = startOf(locale)
  return `<h2 style="margin:24px 0 16px;padding-${side}:12px;border-${side}:1px solid ${RED};font-size:20px;line-height:1.35;font-weight:600;color:${INK};text-align:${side};">${escapeHtml(text)}</h2>`
}

/** The main button of the letter, one per letter. The cell carries the colour, so Outlook shows it too. */
export function mailDesignButton(locale: MailSignatureLocale, href: string, label: string): string {
  const side = startOf(locale)
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="${side}" dir="${dirOf(locale)}" style="margin:4px 0 8px;"><tr><td bgcolor="${RED}" style="background:${RED};border-radius:8px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 26px;font-family:${fontOf(locale)};font-size:16px;line-height:22px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table><div style="clear:both;height:1px;line-height:1px;font-size:1px;">&nbsp;</div>`
}

export function mailDesignDate(locale: MailSignatureLocale, ms: number): string {
  return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jerusalem',
  }).format(ms)
}

export function buildDesignedMail(input: {
  locale: MailSignatureLocale
  subject: string
  /** Text shown next to the subject in the inbox list. */
  preheader: string
  subtitle: string
  picture: MailPicture
  dateMs: number
  /** Card content, already HTML. */
  bodyHtml: string
  /** Footer content, already HTML. */
  footerHtml: string
  pixelUrl: string | null
}): string {
  const { locale } = input
  const dir = dirOf(locale)
  const font = fontOf(locale)
  const home = HOME_URL[locale]
  const social = MAIL_SIGNATURE_SOCIAL_LINKS.map(
    (link) =>
      `<td style="padding:0 8px;"><a href="${escapeHtml(link.href)}" style="text-decoration:none;color:${MUTED};font-size:12px;"><img src="${imageUrl(link.label.toLowerCase())}" width="36" height="36" alt="${escapeHtml(link.label)}" style="display:block;border:0;width:36px;height:36px;"></a></td>`,
  ).join('')

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(input.subject)}</title>
<style>
:root{color-scheme:light only;}
@media (max-width:480px){
.m-side{padding-left:16px!important;padding-right:16px!important;}
.m-card{padding:16px 16px 8px!important;}
.m-title{font-size:22px!important;}
.m-head{padding-top:28px!important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(input.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" dir="${dir}" bgcolor="${PANEL}" style="max-width:600px;background:${PANEL};font-family:${font};color:${INK};">
<tr><td class="m-side" style="padding:28px 36px 0;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" dir="${dir}"><tr>
<td align="${startOf(locale)}" style="vertical-align:middle;"><a href="${home}" style="text-decoration:none;color:${INK};"><img src="${imageUrl('logo')}" width="142" height="39" alt="Erythro.ai" style="display:block;border:0;width:142px;height:39px;"></a></td>
<td align="${endOf(locale)}" style="vertical-align:middle;font-size:13px;line-height:1.5;font-weight:600;color:${INK};white-space:nowrap;">${escapeHtml(mailDesignDate(locale, input.dateMs))}</td>
</tr></table>
</td></tr>
<tr><td class="m-side m-head" align="center" style="padding:40px 36px 28px;text-align:center;">
<h1 class="m-title" style="margin:0 0 12px;font-size:28px;line-height:1.3;font-weight:600;color:${INK};text-align:center;word-break:break-word;">${escapeHtml(input.subject)}</h1>
<p style="margin:0;font-size:16px;line-height:1.5;color:${MUTED};text-align:center;">${escapeHtml(input.subtitle)}</p>
</td></tr>
<tr><td class="m-side" style="padding:0 36px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" dir="${dir}" bgcolor="${CARD}" style="background:${CARD};"><tr><td class="m-card" dir="${dir}" style="padding:32px 32px 16px;text-align:${startOf(locale)};word-break:break-word;">
<img src="${imageUrl(input.picture)}" width="464" alt="" style="display:block;border:0;width:100%;max-width:100%;height:auto;margin:0 0 24px;">
${input.bodyHtml}
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:32px 16px 24px;"><table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr>${social}</tr></table></td></tr>
<tr><td class="m-side" style="padding:0 36px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="height:1px;line-height:1px;font-size:1px;background:${LINE};">&nbsp;</td></tr></table></td></tr>
<tr><td class="m-side" align="center" dir="${dir}" style="padding:20px 36px 32px;font-size:12px;line-height:1.5;color:${MUTED};text-align:center;">${input.footerHtml}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
${input.pixelUrl ? `<img src="${escapeHtml(input.pixelUrl)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;">` : ''}
</body>
</html>`
}
