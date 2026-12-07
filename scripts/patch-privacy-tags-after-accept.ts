/**
 * Privacy Policy §4: Google tag and Meta Pixel are not loaded before Accept (PIT-197, 2026-12-07). Run after the deploy.
 * Replaces one phrase in the CMS text — CMS overrides code on the live site.
 * Only §4 paragraphs and statementDate change; everything else in the global is written back as read.
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-tags-after-accept.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-tags-after-accept.ts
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
    'The Google tag and Meta Pixel base code are present site-wide with consent denied / revoked by default. The LinkedIn Insight Tag is not loaded at all until you accept.',
    'The Google tag, Meta Pixel and LinkedIn Insight Tag are not loaded at all until you accept.',
  ],
  ru: [
    'Google-тег и базовый код Meta Pixel присутствуют на сайте с согласием по умолчанию denied / revoke. LinkedIn Insight Tag до согласия не загружается вовсе.',
    'Google-тег, Meta Pixel и LinkedIn Insight Tag до согласия не загружаются вовсе.',
  ],
  he: [
    'תג Google וקוד הבסיס של Meta Pixel קיימים באתר עם הסכמה חסומה / revoked כברירת מחדל. LinkedIn Insight Tag אינו נטען כלל לפני האישור.',
    'תג Google,‏ Meta Pixel ו־LinkedIn Insight Tag אינם נטענים כלל לפני האישור.',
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
      console.log(`[${loc}] §4 already updated`)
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
