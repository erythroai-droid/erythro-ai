/**
 * Local preview server for the follow-up letters: letter / language / width switch, pictures from `public/`.
 * No DB, no SMTP, nothing is sent. Sample audit data.
 *
 *   pnpm exec tsx watch scripts/preview-mail-design.ts [port]
 */
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildNurtureLetter, type NurtureLocale } from '../src/lib/auditNurtureCopy'

const PORT = Number(process.argv[2]) || 3290
const IMAGES = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images', 'mail')

const LETTERS = {
  '2': { title: 'Письмо 2', step: 2 },
  '3': { title: 'Письмо 3', step: 3 },
  '3t': { title: 'Письмо 3 после разговора', step: 3, variant: 'after_talk' },
  '1': { title: 'Письмо 1 (без оформления)', step: 1, offer: 'ai' },
} as const
const LOCALES = { ru: 'Русский', en: 'English', he: 'עברית' } as const
const VIEWS = { both: 'Оба', desktop: 'Компьютер', phone: 'Телефон' } as const

const has = <T extends object>(o: T, k: string | null): k is Extract<keyof T, string> => k != null && Object.hasOwn(o, k)

function render(id: keyof typeof LETTERS, locale: NurtureLocale) {
  const l = LETTERS[id]
  return buildNurtureLetter({
    step: l.step,
    variant: 'variant' in l ? l.variant : undefined,
    offer: 'offer' in l ? l.offer : undefined,
    locale,
    orderId: 'AUD-301',
    audit: {
      site: 'mustang.erythro.ai',
      score: 58,
      pillars: { speed: 63, leads: 45, seo: 65, security: 65, ai: 43 },
      mobilePerf: 63,
      lcp: '9.1 s',
      search: { checked: 3, inTop10: 0 },
      tracking: { ga4: true, metaPixel: false, clickMap: false, gtm: false },
    },
    links: {
      wa: '#wa',
      report: '#report',
      unsubscribe: '#unsubscribe',
      pro: '#pro',
      caseUrl: (slug) => `#${slug}`,
      pixel: null,
    },
  })
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function page(id: keyof typeof LETTERS, locale: NurtureLocale, view: keyof typeof VIEWS): string {
  const letter = render(id, locale)
  const group = (items: Record<string, string>, key: string, current: string) =>
    `<nav>${Object.entries(items)
      .map(([k, title]) => {
        const q = new URLSearchParams({ letter: id, lang: locale, view, [key]: k })
        return `<a href="/?${q}"${k === current ? ' aria-current="true"' : ''}>${title}</a>`
      })
      .join('')}</nav>`
  const frame = (w: number, title: string) =>
    `<iframe title="${title}" src="/letter?letter=${id}&lang=${locale}" scrolling="no" style="width:${w}px" onload="new ResizeObserver(()=>{this.style.height=this.contentDocument.body.offsetHeight+'px'}).observe(this.contentDocument.body)"></iframe>`
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Макеты писем</title>
<style>
body{margin:0;background:#e4e4e4;color:#1e1e1e;font:14px/1.5 Inter,Arial,sans-serif}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #d2d2d2;padding:12px 16px;display:flex;flex-wrap:wrap;gap:8px 24px}
nav{display:flex;flex-wrap:wrap;gap:4px}
a{padding:6px 10px;border-radius:6px;color:#1e1e1e;text-decoration:none}
a:hover{background:#f3f3f3}a:focus-visible{outline:2px solid #1e1e1e}a[aria-current]{background:#e4e4e4;font-weight:600}
p{margin:0;padding:12px 16px 0}
main{display:flex;flex-wrap:wrap;gap:16px;padding:16px;align-items:flex-start}
iframe{border:0;background:#fff;height:1500px;max-width:100%}
</style></head><body>
<header>${group(Object.fromEntries(Object.entries(LETTERS).map(([k, l]) => [k, l.title])), 'letter', id)}${group(LOCALES, 'lang', locale)}${group(VIEWS, 'view', view)}</header>
<p>От: ${esc(letter.fromName)} · Тема: <b dir="auto">${esc(letter.subject)}</b></p>
<main>${view === 'phone' ? '' : frame(680, 'Компьютер')}${view === 'desktop' ? '' : frame(375, 'Телефон')}</main></body></html>`
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const image = url.pathname.match(/^\/images\/mail\/([a-z]+\.png)$/)
  if (image) {
    const file = await readFile(join(IMAGES, image[1]!)).catch(() => null)
    res.writeHead(file ? 200 : 404, { 'content-type': 'image/png', 'cache-control': 'no-store' }).end(file ?? undefined)
    return
  }
  if (url.pathname !== '/' && url.pathname !== '/letter') {
    res.writeHead(404).end()
    return
  }
  const q = url.searchParams
  const id = has(LETTERS, q.get('letter')) ? (q.get('letter') as keyof typeof LETTERS) : '2'
  const locale = has(LOCALES, q.get('lang')) ? (q.get('lang') as NurtureLocale) : 'ru'
  const view = has(VIEWS, q.get('view')) ? (q.get('view') as keyof typeof VIEWS) : 'both'
  const html =
    url.pathname === '/letter'
      ? render(id, locale).html.replaceAll('https://erythro.ai/images/mail/', '/images/mail/')
      : page(id, locale, view)
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html)
}).listen(PORT, '127.0.0.1', () => console.log(`Letters: http://localhost:${PORT}`))
