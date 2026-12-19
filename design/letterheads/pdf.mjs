/**
 * Saves every template in this folder as a PDF in ./pdf and prints how much room is left on each page.
 *
 *   node design/letterheads/pdf.mjs            (needs node_modules and Chrome)
 *   PW_ROOT=C:/dev/erythro-ai/package.json node design/letterheads/pdf.mjs   from a worktree
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(DIR, 'pdf')
const NAMES = {
  'ru-blank': 'Erythro.ai-blank-RU', 'he-blank': 'Erythro.ai-blank-HE',
  'ru-kp': 'Erythro.ai-proposal-RU', 'he-kp': 'Erythro.ai-proposal-HE',
  'ru-contract': 'Erythro.ai-contract-RU', 'he-contract': 'Erythro.ai-contract-HE',
  'ru-brief': 'Erythro.ai-brief-RU', 'he-brief': 'Erythro.ai-brief-HE',
}

fs.mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('@playwright/test')
const browser = await chromium.launch({ channel: 'chrome' })
for (const [file, name] of Object.entries(NAMES)) {
  const tab = await browser.newPage({ viewport: { width: 900, height: 1200 } })
  await tab.goto(pathToFileURL(path.join(DIR, `${file}.html`)).href, { waitUntil: 'networkidle' })
  await tab.evaluate(() => document.fonts.ready)
  const fit = await tab.evaluate(() => [...document.querySelectorAll('.page')].map((p) => {
    const main = p.querySelector('main').getBoundingClientRect()
    const foot = p.querySelector('.lh-foot').getBoundingClientRect()
    return { free: Math.round((foot.top - main.bottom) * 0.75), over: p.scrollHeight - p.clientHeight }
  }))
  await tab.pdf({ path: path.join(OUT, `${name}.pdf`), preferCSSPageSize: true, printBackground: true, tagged: true })
  console.log(file, JSON.stringify(fit))
  await tab.close()
}
await browser.close()
