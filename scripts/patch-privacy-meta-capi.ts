/**
 * Privacy Policy (2026-12-14, PIT-202): AI-audit landings without a cookie banner + server-side Meta
 * Conversions API on every form submission.
 * §4 — appends the last two paragraphs of legalPages.privacy §4 (no banner on ai-audit-*; CAPI Lead), if missing.
 * §5 — bullets replaced with the code version (Google / Meta / LinkedIn / Vercel wording changed).
 * CMS overrides code on the live site. Only §4 paragraphs, §5 bullets and statementDate change;
 * everything else in the global is written back as read.
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-meta-capi.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-meta-capi.ts
 * Live site cache: soft-save Legal — Privacy Policy in the production admin afterwards.
 */
import './import-project/lib/load-env'

import { getPayload } from 'payload'
import config from '../src/payload.config'
import { legalPages } from '../src/lib/legalPages'

const DRY = process.argv.includes('--dry')
const LOCALES = ['en', 'ru', 'he'] as const
const STATEMENT_DATE = legalPages.privacy.updatedAt
const ADDED_S4_PARAGRAPHS = 2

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
    const sections = (doc.sections || []) as Array<
      Record<string, unknown> & { heading?: string; paragraphs?: string; bullets?: string }
    >
    const s4 = sections[3]
    const s5 = sections[4]
    if (!s4?.heading?.startsWith('4.') || !s5?.heading?.startsWith('5.')) {
      throw new Error(`[${loc}] unexpected section order: ${sections.map((s) => s.heading).join(' | ')}`)
    }

    // §4: keep the CMS paragraphs as edited in the admin; append the new ones that are missing.
    const added = code[3].paragraphs[loc].slice(-ADDED_S4_PARAGRAPHS)
    let p4 = String(s4.paragraphs || '').trim()
    const missing = added.filter((p) => !p4.includes(p))
    for (const p of missing) p4 = `${p4}\n\n${p}`

    // §5: code bullets, one per line (same format as patch-privacy-linkedin.ts).
    const b5 = (code[4].bullets?.[loc] || []).join('\n')
    const b5Same = String(s5.bullets || '').trim() === b5

    if (!missing.length && b5Same) {
      console.log(`[${loc}] already up to date`)
      continue
    }
    const next = sections.map((s, i) => {
      if (i === 3) return { ...s, paragraphs: p4 }
      if (i === 4) return { ...s, bullets: b5 }
      return s
    })
    console.log(`[${loc}] statementDate ${doc.statementDate} → ${STATEMENT_DATE}`)
    for (const p of missing) console.log(`[${loc}] §4 + ${short(p)}`)
    console.log(`[${loc}] §5 bullets ${b5Same ? 'same' : 'replaced from code'}`)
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
