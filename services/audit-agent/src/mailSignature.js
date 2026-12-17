/**
 * Company signature for the report email («письмо №0»).
 *
 * Copy of `src/lib/mailSignature.ts` (site: follow-up series, team@ letters):
 * the worker is a separate package on the VPS and cannot import site code.
 * Change both files together.
 *
 *   Vadym
 *   Erythro.ai — Eilat, Israel
 *   Design & branding · Motion design · High-speed websites · …
 *   erythro.ai · WhatsApp +972 50-530-8305
 *   LinkedIn · Facebook · Instagram · YouTube
 */

export const WHATSAPP_DISPLAY = '+972 50-530-8305'
export const WHATSAPP_URL = 'https://wa.me/972505308305'

const SOCIAL_LINKS = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/erythro-ai' },
  { label: 'Facebook', href: 'https://www.facebook.com/erythro.ai' },
  { label: 'Instagram', href: 'https://www.instagram.com/erythro.ai/' },
  { label: 'YouTube', href: 'https://www.youtube.com/@ErythroAi' },
]

/** Plain-text stand-in for the rule above the signature. */
const RULE_TEXT = '————————————————'

const SITE_URL = {
  en: 'https://erythro.ai',
  ru: 'https://erythro.ai/ru',
  he: 'https://erythro.ai/he',
}

const COPY = {
  ru: {
    signer: 'Вадим',
    location: 'Израиль, Эйлат',
    services:
      'Дизайн и брендинг · Motion-дизайн · Высокоскоростные сайты · Видимость в Google и AI-поиске · AI-автоматизация',
  },
  en: {
    signer: 'Vadym',
    location: 'Eilat, Israel',
    services:
      'Design & branding · Motion design · High-speed websites · Google & AI search visibility · AI automation',
  },
  he: {
    signer: 'ודים',
    location: 'אילת, ישראל',
    services: 'עיצוב ומיתוג · מושן דיזיין · אתרים מהירים במיוחד · נראות בגוגל ובחיפוש AI · אוטומציה עם AI',
  },
}

function lang(locale) {
  return locale === 'ru' || locale === 'he' ? locale : 'en'
}

/** Hebrew: isolate an LTR run so bidi keeps it in one piece (U+2066 … U+2069). */
const ltr = (value) => `⁦${value}⁩`

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Text runs (`\n` = line break) and links `{ href, label }`. */
export function mailSignatureParts(locale) {
  const l = lang(locale)
  const c = COPY[l]
  // One link «WhatsApp +972…», isolated as LTR in Hebrew so the number stays next to the label.
  const waLabel = `WhatsApp ${WHATSAPP_DISPLAY}`
  const parts = [
    `${c.signer}\nErythro.ai — ${c.location}\n${c.services}\n`,
    { href: SITE_URL[l], label: 'erythro.ai' },
    ' · ',
    { href: WHATSAPP_URL, label: l === 'he' ? ltr(waLabel) : waLabel },
    '\n',
  ]
  SOCIAL_LINKS.forEach((link, i) => {
    if (i > 0) parts.push(' · ')
    parts.push({ ...link })
  })
  return parts
}

/** Plain-text signature with the rule line on top; links as «label (href)». */
export function mailSignatureText(locale) {
  const body = mailSignatureParts(locale)
    .map((part) => (typeof part === 'string' ? part : `${part.label} (${part.href})`))
    .join('')
  return `${RULE_TEXT}\n${body}`
}

/** HTML signature: a muted 13px paragraph with a thin rule above it. */
export function mailSignatureHtml(locale) {
  const rtl = lang(locale) === 'he'
  const dir = rtl ? 'rtl' : 'ltr'
  const align = rtl ? 'right' : 'left'
  const linkStyle = 'color:#555555;text-decoration:underline;'
  const inner = mailSignatureParts(locale)
    .map((part) =>
      typeof part === 'string'
        ? escapeHtml(part).replace(/\n/g, '<br>')
        : `<a href="${escapeHtml(part.href)}" style="${linkStyle}">${escapeHtml(part.label)}</a>`,
    )
    .join('')
  const style = `margin:22px 0 0;padding-top:14px;border-top:1px solid #dddddd;direction:${dir};text-align:${align};font-size:13px;line-height:1.5;color:#555555;`
  return `<p dir="${dir}" style="${style}">${inner}</p>`
}
