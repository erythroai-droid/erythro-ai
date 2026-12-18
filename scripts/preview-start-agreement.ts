/**
 * Preview of the «start» agreement draft (§16): RU / EN / HE, sprint and single job.
 * Run: pnpm exec tsx scripts/preview-start-agreement.ts [out.html]
 * Writes one HTML page with every variant; nothing is sent.
 */
import { writeFileSync } from 'node:fs'
import { nurtureLetterOneDeal, pickNurtureOffer, type NurtureLocale } from '@/lib/auditNurtureCopy'
import { buildStartAgreement, startPrecheck, type StartSpeedMeasure } from '@/lib/startReplyCopy'

const out = process.argv[2] || 'docs/reports/start-agreement-preview.html'
const nowIso = new Date().toISOString()
const pillars = { speed: 63, leads: 45, seo: 65, security: 65, ai: 43 }
const audit = { site: 'example.co.il', score: 58, pillars, mobilePerf: 63, lcp: '9.1 s' }
const speed: StartSpeedMeasure = { at: nowIso, url: 'https://example.co.il/', runs: 5, score: 48, lcpMs: 5240, ttfbMs: 1720 }

type Variant = { title: string; locale: NurtureLocale; build: () => ReturnType<typeof buildStartAgreement>; checks: string[] }

const offer = pickNurtureOffer(audit)
const deal = nurtureLetterOneDeal(pillars, offer)
const variants: Variant[] = (['ru', 'en', 'he'] as const).map((locale) => ({
  title: `Спринт по отчёту + альтернатива — ${locale.toUpperCase()}`,
  locale,
  build: () =>
    buildStartAgreement({
      locale,
      site: audit.site,
      sprint: deal.sprint,
      job: deal.job,
      offer,
      pillars,
      auditAt: '2026-12-17T08:00:00.000Z',
      tracking: { ga4: true, metaPixel: false, clickMap: false, gtm: false },
      speed,
      replySubject: locale === 'ru' ? 'Что мешает example.co.il получать заявки' : null,
      nowIso,
    }),
  checks: startPrecheck({ sprint: deal.sprint, job: deal.job, offer, speed, technologies: ['WordPress'] }),
}))
variants.push({
  title: 'Одна работа (аналитика, спринта нет) — RU',
  locale: 'ru',
  build: () =>
    buildStartAgreement({
      locale: 'ru',
      site: 'good-site.co.il',
      sprint: null,
      job: 'analytics',
      offer: 'analytics',
      pillars: { speed: 95, leads: 92, seo: 94, security: 96, ai: 90 },
      auditAt: '2026-12-17T08:00:00.000Z',
      tracking: { ga4: true, metaPixel: false, clickMap: false, gtm: true },
      speed: null,
      replySubject: null,
      nowIso,
    }),
  checks: [],
})

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const blocks = variants
  .map((v) => {
    const a = v.build()
    const checks = v.checks.length
      ? `<p style="background:#fff7e0;padding:8px 12px;border-radius:6px;font-size:13px;"><b>Проверки для команды:</b><br>${v.checks.map(esc).join('<br>')}</p>`
      : ''
    return `<section style="margin:0 0 40px;"><h2 style="font:600 18px/1.5 Inter,Arial,sans-serif;border-left:1px solid #999;padding-left:10px;">${esc(v.title)}</h2>
<p style="font:13px/1.5 Inter,Arial,sans-serif;color:#555;">Тема: <b>${esc(a.subject)}</b> · объём для команды: ${esc(a.scope)}</p>${checks}
<div style="border:1px solid #ddd;border-radius:8px;">${a.html.replace(/^[\s\S]*<body[^>]*>/, '').replace(/<\/body>[\s\S]*$/, '')}</div></section>`
  })
  .join('\n')
writeFileSync(
  out,
  `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Соглашение «начинаем» — предпросмотр</title></head><body style="max-width:760px;margin:24px auto;padding:0 16px;font-family:Inter,Arial,sans-serif;"><h1 style="font:700 24px/1.5 Inter,Arial,sans-serif;">Черновик соглашения после «начинаем»</h1><p style="font-size:14px;line-height:1.5;color:#555;">Пример: сайт example.co.il, шкалы 63 / 45 / 65 / 65 / 43, замер PageSpeed: балл 48, LCP 5,2 с, сервер 1,7 с. Черновик кладётся в team@ → «Черновики»; клиенту сам не уходит.</p>${blocks}</body></html>`,
)
console.log(`written ${out}`)
