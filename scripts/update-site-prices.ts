/**
 * Writes the approved prices and descriptions of services and packages (EN / RU / HE).
 * Data: scripts/assets/site-prices-2026-12-19.mjs. The old documents are saved to
 * .cache/site-prices-backup-*.json before writing.
 *
 *   PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/update-site-prices.ts --dry
 *   PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/update-site-prices.ts
 *   … --brief   only after the «price after brief» code is live: hides the big prices
 *
 * The cache is not dropped from a script (PIT-203): reload any Services page in the admin and Save.
 */
import './import-project/lib/load-env'

process.env.PAYLOAD_DISABLE_PUSH = '1'

import fs from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { BRIEF_PLANS, PLANS, PREFIX, SERVICES } from './assets/site-prices-2026-12-19.mjs'

const DRY = process.argv.includes('--dry')
const BRIEF = process.argv.includes('--brief')
/** --only=<slug>: one service or package, the rest is not touched. */
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length)
const LOCALES = ['en', 'ru', 'he'] as const

/* eslint-disable @typescript-eslint/no-explicit-any */
async function main() {
  const payload: any = await getPayload({ config })

  const bySlug = async (collection: string, slug: string, locale: string) => {
    const res = await payload.find({
      collection,
      where: { slug: { equals: slug } },
      locale,
      fallbackLocale: false,
      depth: 0,
      limit: 1,
    })
    if (!res.docs[0]) throw new Error(`${collection}/${slug} not found`)
    return res.docs[0]
  }

  if (!DRY) {
    const backup: Record<string, any> = {}
    for (const c of ['services', 'solution-plans']) {
      backup[c] = (await payload.find({ collection: c, locale: 'all', depth: 0, limit: 50 })).docs
    }
    const file = path.resolve(`.cache/site-prices-backup-${Date.now()}.json`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(backup, null, 2))
    console.log(`backup: ${file}`)
  }

  for (const [slug, rows] of Object.entries(SERVICES) as [string, any[]][]) {
    if (ONLY && slug !== ONLY) continue
    let ids: (string | null)[] = rows.map((r) => r.id)
    const doc = await bySlug('services', slug, 'en')
    const current: any[] = doc.offerings || []
    // New rows have no fixed id: on a repeated run find them by the English name.
    ids = ids.map((id, i) => id ?? current.find((o) => o.name === rows[i].text.en[0])?.id ?? null)

    console.log(`\n${slug}: ${current.length} → ${rows.length} rows`)
    for (const [i, r] of rows.entries()) {
      const old = current.find((o) => o.id === ids[i])
      const next = BRIEF && r.onRequest ? 'brief' : r.price
      console.log(`  ${old ? old.price : 'new'} → ${next}  ${r.text.ru[0]}`)
    }
    if (DRY) continue

    for (const locale of LOCALES) {
      const offerings = rows.map((r, i) => ({
        ...(ids[i] ? { id: ids[i] } : {}),
        name: r.text[locale][0],
        description: r.text[locale][1],
        price: BRIEF && r.onRequest ? 'brief' : r.price,
        pricePrefix: (PREFIX as any)[r.prefix][locale],
      }))
      const saved = await payload.update({
        collection: 'services',
        id: doc.id,
        locale,
        depth: 0,
        data: { offerings },
      })
      ids = saved.offerings.map((o: any) => o.id)
    }
  }

  for (const [slug, change] of Object.entries(PLANS) as [string, any][]) {
    if (ONLY && slug !== ONLY) continue
    for (const locale of LOCALES) {
      const doc = await bySlug('solution-plans', slug, locale)
      const addons = (doc.addons || []).filter((a: any) => !change.dropAddons.includes(a.addonId))
      const data: any = {
        addons,
        ...(change.price ? { price: change.price } : {}),
        ...(change.text?.[locale] || {}),
      }
      if (change.seoReplace && doc.seo?.description) {
        const [from, to] = change.seoReplace
        data.seo = {
          ...doc.seo,
          title: doc.seo.title?.replace(from, to),
          description: doc.seo.description.replace(from, to),
        }
      }
      console.log(
        `\n${slug} [${locale}] ${doc.price} → ${change.price || doc.price}, add-ons ${(doc.addons || []).length} → ${addons.length}`,
        JSON.stringify({ ...change.text?.[locale], seo: data.seo }),
      )
      if (!DRY) {
        await payload.update({ collection: 'solution-plans', id: doc.id, locale, depth: 0, data })
      }
    }
  }

  if (BRIEF) {
    for (const [slug, change] of Object.entries(BRIEF_PLANS) as [string, any][]) {
      if (ONLY && slug !== ONLY) continue
      for (const locale of LOCALES) {
        const doc = await bySlug('solution-plans', slug, locale)
        const features = (doc.features || []).map((f: any) =>
          /subscription|подписка|מנוי/i.test(f.label || '')
            ? { ...f, value: change.subscriptionValue[locale] }
            : f,
        )
        console.log(`\n${slug} [${locale}] ${doc.price} → brief`)
        if (!DRY) {
          await payload.update({
            collection: 'solution-plans',
            id: doc.id,
            locale,
            depth: 0,
            data: { price: 'brief', features },
          })
        }
      }
    }
  }

  console.log(DRY ? '\n(dry run — nothing written)' : '\nDone. Reload a Services page in the admin and Save.')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
