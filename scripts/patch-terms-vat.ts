/**
 * Terms of Use §7: prices are final, no VAT is added (2026-12-19).
 * Swaps one sentence in legal-terms (CMS overrides code on the live site) and updates statementDate.
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-terms-vat.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-terms-vat.ts
 * Live site cache: soft-save Legal — Terms of Use in the production admin afterwards (reload it first).
 */
import './import-project/lib/load-env'

import { getPayload } from 'payload'
import config from '../src/payload.config'

const DRY = process.argv.includes('--dry')
const LOCALES = ['en', 'ru', 'he'] as const
const STATEMENT_DATE = '2026-12-19'

const SWAP: Record<(typeof LOCALES)[number], [string, string]> = {
  en: [
    'Published package prices may change and may exclude VAT where applicable.',
    'Published package prices may change. Prices are final; no VAT is added.',
  ],
  ru: [
    'Опубликованные пакетные цены могут изменяться и могут не включать НДС, где это применимо',
    'Опубликованные пакетные цены могут изменяться. Цены окончательные, НДС не начисляется.',
  ],
  he: [
    'מחירי החבילות שפורסמו עשויים להשתנות ועשויים לא לכלול מע"מ במידת הצורך.',
    'מחירי החבילות שפורסמו עשויים להשתנות. המחירים סופיים ולא מתווסף להם מע"מ.',
  ],
}

async function main() {
  if (process.env.PAYLOAD_DISABLE_PUSH !== '1') {
    throw new Error('Run with cross-env PAYLOAD_DISABLE_PUSH=1 (PIT-191)')
  }
  const payload = await getPayload({ config })
  console.log(DRY ? 'DRY RUN' : 'APPLY')

  for (const loc of LOCALES) {
    const doc = await payload.findGlobal({ slug: 'legal-terms', locale: loc, depth: 0, overrideAccess: true })
    const sections = (doc.sections || []) as Array<Record<string, unknown> & { heading: string; paragraphs?: string | null }>
    const [from, to] = SWAP[loc]
    const hits = sections.filter((s) => s.paragraphs?.includes(from)).length
    const done = sections.some((s) => s.paragraphs?.includes(to))
    if (hits !== 1 && !done) throw new Error(`[${loc}] sentence found ${hits} times, expected 1`)

    const next = sections.map((s) => (s.paragraphs ? { ...s, paragraphs: s.paragraphs.replace(from, to) } : s))
    console.log(`[${loc}] ${sections.length} sections, date ${doc.statementDate} → ${STATEMENT_DATE}, ${done ? 'already new' : `→ ${to}`}`)
    if (!DRY) {
      await payload.updateGlobal({
        slug: 'legal-terms',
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
