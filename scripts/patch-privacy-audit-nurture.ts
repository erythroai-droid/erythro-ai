/**
 * Privacy Policy §3: add the free-audit follow-up emails paragraph (audit nurture series, 2026-12-06),
 * or replace the old «up to 5 emails over 12 days» one with «up to 3 over 7 days» (2026-12-17).
 * Copies the code default (legalPages.privacy §3 last paragraph) into CMS — CMS overrides code on the live site.
 * Only §3 paragraphs and statementDate change; everything else in the global is written back as read.
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-audit-nurture.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-audit-nurture.ts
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
/** The paragraph of the old series («up to 5 emails over 12 days»), replaced by the code default. */
const OLD_SERIES_MARKERS = ['5 follow-up emails over 12 days', '5 писем за 12 дней', '5 מיילים במשך 12 יום']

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
    const s3 = sections[2]
    if (!s3?.heading?.startsWith('3.')) {
      throw new Error(`[${loc}] unexpected section order: ${sections.map((s) => s.heading).join(' | ')}`)
    }
    const codeParas = code[2].paragraphs[loc]
    const added = codeParas[codeParas.length - 1]
    const current = String(s3.paragraphs || '')
    if (current.includes(added)) {
      console.log(`[${loc}] §3 already has the follow-up emails paragraph`)
      continue
    }
    // Keep the CMS paragraphs as edited in the admin. The paragraph of the old 5-letter series
    // (2026-12-06) is replaced in place; otherwise the new one is appended.
    const paras = current.trim().split(/\n\s*\n/)
    const old = paras.findIndex((p) => OLD_SERIES_MARKERS.some((m) => p.includes(m)))
    if (old >= 0) {
      console.log(`[${loc}] §3 − ${short(paras[old]!)}`)
      paras[old] = added
    } else {
      paras.push(added)
    }
    const nextParas = paras.join('\n\n')
    const next = sections.map((s, i) => (i === 2 ? { ...s, paragraphs: nextParas } : s))
    console.log(`[${loc}] statementDate ${doc.statementDate} → ${STATEMENT_DATE}`)
    console.log(`[${loc}] §3 + ${short(added)}`)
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
