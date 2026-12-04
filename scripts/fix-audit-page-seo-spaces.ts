/**
 * Fix HE/RU SEO copy on the audit-page CMS global:
 * - HE title: double space left after removing «בחינם»
 * - HE metaDescription: space before colon
 * - RU title: «AI аудит» → «AI-аудит» (same as description)
 *
 * Usage: PAYLOAD_DISABLE_PUSH=1 pnpm exec tsx scripts/fix-audit-page-seo-spaces.ts
 */
import 'dotenv/config'

process.env.PAYLOAD_DISABLE_PUSH = '1'

import { getPayload } from 'payload'
import config from '../src/payload.config'
import { pingSiteRevalidate } from './import-project/lib/ping-revalidate'

const HE_TITLE = 'ביקורת אתר AI וכלי נראות AI'
const HE_META =
  'ביקורת אתר AI: בדיקת מהירות, UX, SEO ומוכנות לחיפוש ב-ChatGPT ו-Perplexity. ציון 0–100 ו-3 סיכונים מובילים. קבלו דוח מוכן לעסק!'
const RU_TITLE = 'AI-аудит сайта и AI Visibility'

async function run() {
  const payload = await getPayload({ config })

  const he = await payload.findGlobal({
    slug: 'audit-page',
    locale: 'he',
    depth: 0,
    overrideAccess: true,
  })
  console.log('HE before title:', JSON.stringify(he.title))
  console.log('HE before meta:', JSON.stringify(he.metaDescription))

  await payload.updateGlobal({
    slug: 'audit-page',
    locale: 'he',
    data: {
      title: HE_TITLE,
      metaDescription: HE_META,
    },
    depth: 0,
    overrideAccess: true,
  })
  console.log('✓ audit-page/he title + metaDescription')

  const ru = await payload.findGlobal({
    slug: 'audit-page',
    locale: 'ru',
    depth: 0,
    overrideAccess: true,
  })
  console.log('RU before title:', JSON.stringify(ru.title))

  if (typeof ru.title === 'string' && ru.title.includes('AI аудит') && !ru.title.includes('AI-аудит')) {
    await payload.updateGlobal({
      slug: 'audit-page',
      locale: 'ru',
      data: { title: RU_TITLE },
      depth: 0,
      overrideAccess: true,
    })
    console.log('✓ audit-page/ru title →', RU_TITLE)
  } else if (ru.title === RU_TITLE) {
    console.log('  RU title already hyphenated')
  } else {
    console.log('  RU title left as-is:', JSON.stringify(ru.title))
  }

  console.log('Busting site cache…')
  await pingSiteRevalidate(['/audit', '/ru/audit', '/he/audit'])

  console.log('Done.')
  process.exit(0)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
