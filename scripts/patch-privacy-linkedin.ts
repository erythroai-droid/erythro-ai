/**
 * Cookie banner + Privacy Policy: mention Google Ads, Meta Pixel and LinkedIn Insight Tag (2026-12-04).
 * Copies the code defaults into CMS (CMS overrides code on the live site):
 * - site-settings.cookieMessage ← cookieConsent.message
 * - legal-privacy.statementDate, §4 paragraphs, §5 bullets ← legalPages.privacy
 * - legal-privacy §6: one retention sentence swapped in place
 *
 * Usage (env must be set before the process starts, see PIT-191):
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-linkedin.ts --dry
 *   pnpm exec cross-env PAYLOAD_DISABLE_PUSH=1 tsx scripts/patch-privacy-linkedin.ts
 * Live site cache: soft-save Legal — Privacy Policy in the production admin afterwards.
 */
import './import-project/lib/load-env'

import { getPayload } from 'payload'
import config from '../src/payload.config'
import { legalPages } from '../src/lib/legalPages'
import { cookieConsent } from '../src/translations'

const DRY = process.argv.includes('--dry')
const LOCALES = ['en', 'ru', 'he'] as const
const STATEMENT_DATE = '2026-12-04'

const RETENTION_SWAP: Record<(typeof LOCALES)[number], [string, string]> = {
  en: [
    'Analytics data follows the retention configured in Google Analytics and Vercel Web Analytics.',
    'Analytics and ad-measurement data follow the retention set by Google, Meta, LinkedIn, and Vercel Web Analytics.',
  ],
  ru: [
    'Данные аналитики хранятся согласно настройкам Google Analytics и Vercel Web Analytics.',
    'Данные аналитики и измерения рекламы хранятся по правилам Google, Meta, LinkedIn и Vercel Web Analytics.',
  ],
  he: [
    'נתוני אנליטיקה נשמרים לפי הגדרות Google Analytics ו־Vercel Web Analytics.',
    'נתוני אנליטיקה ומדידת פרסום נשמרים לפי הכללים של Google, Meta, LinkedIn ו־Vercel Web Analytics.',
  ],
}

const short = (s: string) => (s.length > 110 ? `${s.slice(0, 110)}…` : s)

async function main() {
  if (process.env.PAYLOAD_DISABLE_PUSH !== '1') {
    throw new Error('Run with cross-env PAYLOAD_DISABLE_PUSH=1 (PIT-191)')
  }
  const payload = await getPayload({ config })
  console.log(DRY ? 'DRY RUN' : 'APPLY')
  const code = legalPages.privacy.sections

  for (const loc of LOCALES) {
    // Site settings: cookie banner text
    const settings = await payload.findGlobal({ slug: 'site-settings', locale: loc, depth: 0, overrideAccess: true })
    const nextCookie = cookieConsent.message[loc]
    console.log(`[${loc}] cookieMessage: ${settings.cookieMessage === nextCookie ? 'same' : `→ ${short(nextCookie)}`}`)
    if (!DRY && settings.cookieMessage !== nextCookie) {
      await payload.updateGlobal({ slug: 'site-settings', locale: loc, overrideAccess: true, data: { cookieMessage: nextCookie } })
    }

    // Privacy policy
    const doc = await payload.findGlobal({ slug: 'legal-privacy', locale: loc, depth: 0, overrideAccess: true })
    const sections = (doc.sections || []) as Array<Record<string, unknown> & { heading?: string; paragraphs?: string; bullets?: string }>
    const s4 = sections[3], s5 = sections[4], s6 = sections[5]
    if (!s4?.heading?.startsWith('4.') || !s5?.heading?.startsWith('5.') || !s6?.heading?.startsWith('6.')) {
      throw new Error(`[${loc}] unexpected section order: ${sections.map((s) => s.heading).join(' | ')}`)
    }
    const [oldRet, newRet] = RETENTION_SWAP[loc]
    const p6 = String(s6.paragraphs || '')
    if (!p6.includes(oldRet) && !p6.includes(newRet)) throw new Error(`[${loc}] §6 retention sentence not found`)

    const next = sections.map((s, i) => {
      if (i === 3) return { ...s, paragraphs: code[3].paragraphs[loc].join('\n\n') }
      if (i === 4) return { ...s, bullets: (code[4].bullets?.[loc] || []).join('\n') }
      if (i === 5) return { ...s, paragraphs: p6.replace(oldRet, newRet) }
      return s
    })
    console.log(`[${loc}] statementDate ${doc.statementDate} → ${STATEMENT_DATE}`)
    console.log(`[${loc}] §4 → ${short(next[3].paragraphs as string)}`)
    console.log(`[${loc}] §5 bullets ${String(s5.bullets || '').split('\n').length} → ${String(next[4].bullets).split('\n').length}`)
    console.log(`[${loc}] §6 ${p6.includes(newRet) ? 'already new' : 'swap retention sentence'}`)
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
