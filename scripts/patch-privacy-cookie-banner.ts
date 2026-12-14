/**
 * Privacy Policy §4: the landing visit log also records the cookie banner choice (lp-events `cookie_banner`, 2026-12-07).
 * Replaces one phrase in the CMS text — CMS overrides code on the live site.
 * Only §4 paragraphs and statementDate change; everything else in the global is written back as read.
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-cookie-banner.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-cookie-banner.ts
 * Live site cache: soft-save Legal — Privacy Policy in the production admin afterwards.
 */
import './import-project/lib/load-env'

import { getPayload } from 'payload'
import config from '../src/payload.config'
import { legalPages } from '../src/lib/legalPages'

const DRY = process.argv.includes('--dry')
const LOCALES = ['en', 'ru', 'he'] as const
const STATEMENT_DATE = legalPages.privacy.updatedAt

/** [old phrase, new phrase] — the new one matches src/lib/legalPages.ts §4. */
const PHRASE = {
  en: [
    'audit submitted, WhatsApp or other button clicked, video controls,',
    'audit submitted, WhatsApp or other button clicked, cookie banner shown and your choice in it, video controls,',
  ],
  ru: [
    'клик по WhatsApp или другой кнопке, управление видео,',
    'клик по WhatsApp или другой кнопке, показ cookie-баннера и ваш выбор в нём, управление видео,',
  ],
  he: [
    'לחיצה על WhatsApp או על כפתור אחר, שליטה בסרטון,',
    'לחיצה על WhatsApp או על כפתור אחר, הצגת באנר ה־Cookie והבחירה שלכם בו, שליטה בסרטון,',
  ],
} as const

async function main() {
  if (process.env.PAYLOAD_DISABLE_PUSH !== '1') {
    throw new Error('Run with cross-env PAYLOAD_DISABLE_PUSH=1 (PIT-191)')
  }
  const payload = await getPayload({ config })
  console.log(DRY ? 'DRY RUN' : 'APPLY')

  for (const loc of LOCALES) {
    const doc = await payload.findGlobal({ slug: 'legal-privacy', locale: loc, depth: 0, overrideAccess: true })
    const sections = (doc.sections || []) as Array<Record<string, unknown> & { heading?: string; paragraphs?: string }>
    const s4 = sections[3]
    if (!s4?.heading?.startsWith('4.')) {
      throw new Error(`[${loc}] unexpected section order: ${sections.map((s) => s.heading).join(' | ')}`)
    }
    const [from, to] = PHRASE[loc]
    const current = String(s4.paragraphs || '')
    if (current.includes(to)) {
      console.log(`[${loc}] §4 already mentions the cookie banner choice`)
      continue
    }
    if (!current.includes(from)) throw new Error(`[${loc}] §4 phrase not found — edit by hand in the admin`)
    const nextParas = current.replace(from, to)
    const next = sections.map((s, i) => (i === 3 ? { ...s, paragraphs: nextParas } : s))
    console.log(`[${loc}] statementDate ${doc.statementDate} → ${STATEMENT_DATE}`)
    console.log(`[${loc}] §4: ${to}`)
    if (!DRY) {
      await payload.updateGlobal({
        slug: 'legal-privacy',
        locale: loc,
        overrideAccess: true,
        data: { statementDate: STATEMENT_DATE, sections: next },
      })
    }
  }
  console.log('done')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
