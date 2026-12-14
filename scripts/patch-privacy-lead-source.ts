/**
 * Privacy Policy §4: add the paragraph on utm_* / referrer saved with a form submission (2026-12-07).
 * Copies the last §4 paragraph of legalPages.privacy into CMS — CMS overrides code on the live site.
 * Only §4 paragraphs and statementDate change; everything else in the global is written back as read.
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-lead-source.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-lead-source.ts
 * Live site cache: soft-save Legal — Privacy Policy in the production admin afterwards.
 */
import './import-project/lib/load-env'

import { getPayload } from 'payload'
import config from '../src/payload.config'
import { legalPages } from '../src/lib/legalPages'

const DRY = process.argv.includes('--dry')
const LOCALES = ['en', 'ru', 'he'] as const
const STATEMENT_DATE = legalPages.privacy.updatedAt

const short = (s: string) => (s.length > 110 ? `${s.slice(0, 110)}…` : s)

async function main() {
  if (process.env.PAYLOAD_DISABLE_PUSH !== '1') {
    throw new Error('Run with cross-env PAYLOAD_DISABLE_PUSH=1 (PIT-191)')
  }
  const payload = await getPayload({ config })
  console.log(DRY ? 'DRY RUN' : 'APPLY')
  const code = legalPages.privacy.sections

  for (const loc of LOCALES) {
    const doc = await payload.findGlobal({ slug: 'legal-privacy', locale: loc, depth: 0, overrideAccess: true })
    const sections = (doc.sections || []) as Array<Record<string, unknown> & { heading?: string; paragraphs?: string }>
    const s4 = sections[3]
    if (!s4?.heading?.startsWith('4.')) {
      throw new Error(`[${loc}] unexpected section order: ${sections.map((s) => s.heading).join(' | ')}`)
    }
    const codeParas = code[3].paragraphs[loc]
    const added = codeParas[codeParas.length - 1]
    const current = String(s4.paragraphs || '')
    if (current.includes(added)) {
      console.log(`[${loc}] §4 already has the traffic-source paragraph`)
      continue
    }
    // Keep the CMS paragraphs as edited in the admin; append the new one.
    const nextParas = `${current.trim()}\n\n${added}`
    const next = sections.map((s, i) => (i === 3 ? { ...s, paragraphs: nextParas } : s))
    console.log(`[${loc}] statementDate ${doc.statementDate} → ${STATEMENT_DATE}`)
    console.log(`[${loc}] §4 + ${short(added)}`)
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
