/**
 * Blog posts: shorten SEO descriptions longer than ~160 chars (SEO audit 2026-12-03, п.4).
 * Values: scripts/assets/blog-seo-description-2026-12-03.json ({ id: { en|ru|he: description } }).
 * Old values are saved next to it as *.backup.json before writing. `seo.title` is kept as is.
 *
 * Usage:
 *   PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/fix-blog-seo-description.ts --dry
 *   PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/fix-blog-seo-description.ts
 */
import './import-project/lib/load-env'

process.env.PAYLOAD_DISABLE_PUSH = '1'

import fs from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'
import config from '../src/payload.config'

const DRY = process.argv.includes('--dry')
type Loc = 'en' | 'ru' | 'he'

const FILE = path.resolve('scripts/assets/blog-seo-description-2026-12-03.json')
const BACKUP = FILE.replace(/\.json$/, '.backup.json')
const values = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, Partial<Record<Loc, string>>>

type Seo = { title?: Partial<Record<Loc, string | null>>; description?: Partial<Record<Loc, string | null>> }

async function main() {
  const payload = await getPayload({ config })
  const backup: Record<string, unknown> = {}

  for (const [id, byLocale] of Object.entries(values)) {
    const doc = (await payload.findByID({ collection: 'blog-posts', id, locale: 'all', depth: 0 })) as {
      slug?: string
      seo?: Seo
    }
    backup[id] = { slug: doc.slug, seo: doc.seo ?? null }
    if (!DRY) fs.writeFileSync(BACKUP, JSON.stringify(backup, null, 2))

    for (const [locale, description] of Object.entries(byLocale) as [Loc, string][]) {
      const old = doc.seo?.description?.[locale] ?? ''
      console.log(`#${id} ${doc.slug} [${locale}] ${[...old].length} → ${[...description].length}: ${description}`)
      if (DRY) continue
      await payload.update({
        collection: 'blog-posts',
        id,
        locale,
        depth: 0,
        data: { seo: { title: doc.seo?.title?.[locale] ?? null, description } } as never,
      })
    }
  }

  console.log(DRY ? '\n(dry run — nothing written)' : `\nBackup: ${BACKUP}`)
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
