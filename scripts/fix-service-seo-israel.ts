/**
 * Services SEO title/description → Israel keywords, ≤ ~60 / ~150 chars (SEO audit 2026-12-03, п.3).
 * Values: scripts/assets/service-seo-israel-2026-12-03.json ({ slug: { en|ru|he: [title, description] } }).
 * Old values are saved next to it as *.backup.json before writing.
 *
 * Usage:
 *   PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/fix-service-seo-israel.ts --dry
 *   PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/fix-service-seo-israel.ts
 */
import './import-project/lib/load-env'

process.env.PAYLOAD_DISABLE_PUSH = '1'

import fs from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'
import config from '../src/payload.config'

const DRY = process.argv.includes('--dry')
const LOCALES = ['en', 'ru', 'he'] as const
type Loc = (typeof LOCALES)[number]

const FILE = path.resolve('scripts/assets/service-seo-israel-2026-12-03.json')
const BACKUP = FILE.replace(/\.json$/, '.backup.json')
const values = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, Record<Loc, [string, string]>>

async function main() {
  const payload = await getPayload({ config })
  const backup: Record<string, unknown> = {}

  for (const [slug, byLocale] of Object.entries(values)) {
    const found = await payload.find({
      collection: 'services',
      where: { slug: { equals: slug } },
      locale: 'all',
      depth: 0,
      limit: 1,
    })
    const doc = found.docs[0] as { id: number | string; seo?: { title?: Record<string, string>; description?: Record<string, string> } } | undefined
    if (!doc) {
      console.log(`!! ${slug}: not found`)
      continue
    }
    backup[slug] = { id: doc.id, seo: doc.seo ?? null }
    if (!DRY) fs.writeFileSync(BACKUP, JSON.stringify(backup, null, 2))

    for (const locale of LOCALES) {
      const [title, description] = byLocale[locale]
      const oldT = doc.seo?.title?.[locale] ?? ''
      const oldD = doc.seo?.description?.[locale] ?? ''
      console.log(`\n${slug} [${locale}] id=${doc.id}`)
      console.log(`  T ${[...oldT].length} → ${[...title].length}: ${title}`)
      console.log(`  D ${[...oldD].length} → ${[...description].length}: ${description}`)
      if (DRY) continue
      await payload.update({
        collection: 'services',
        id: doc.id,
        locale,
        depth: 0,
        data: { seo: { title, description } } as never,
      })
    }
  }

  if (!DRY) {
    console.log(`\nBackup: ${BACKUP}`)
  } else {
    console.log('\n(dry run — nothing written)')
  }
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
