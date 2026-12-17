/**
 * Render all follow-up series letters (3 steps × EN/RU/HE, plus the «after talk» final letter) into one HTML page for review.
 * Pure: no DB, no SMTP. Sample audit = mustang.erythro.ai local run (score 58, NOW.md 2026-12-05).
 *
 *   pnpm exec tsx scripts/preview-audit-nurture.ts <out.html>
 */
import { writeFileSync } from 'node:fs'
import { buildNurtureLetter, type NurtureOffer, type NurtureStep } from '../src/lib/auditNurtureCopy'

const out = process.argv[2] || 'audit-nurture-preview.html'
const steps: Array<{ step: NurtureStep; variant?: 'after_talk'; offer?: NurtureOffer }> = [
  { step: 1, offer: 'ai' },
  { step: 1, offer: 'analytics' },
  { step: 1, offer: 'speed' },
  { step: 1, offer: 'leads' },
  { step: 2 },
  { step: 3 },
  { step: 3, variant: 'after_talk' },
]
const locales = ['ru', 'en', 'he'] as const

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const blocks: string[] = []
for (const { step, variant, offer } of steps) {
  for (const locale of locales) {
    const l = buildNurtureLetter({
      step,
      variant,
      offer,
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
        wa: 'https://erythro.ai/api/mail/go?t=preview',
        report: 'https://erythro.ai/audit/report/301?k=preview',
        unsubscribe: 'https://erythro.ai/unsubscribe?t=preview',
        pro: 'https://erythro.ai/order/audit-pro-ads?t=preview',
        caseUrl: (slug) => `https://erythro.ai/portfolio/${slug}`,
        pixel: null,
      },
    })
    const body = l.html.replace(/^[\s\S]*<body[^>]*>/, '').replace(/<\/body>[\s\S]*$/, '')
    blocks.push(`<section style="border:1px solid #ddd;border-radius:8px;margin:0 0 24px;background:#fff;">
<div style="padding:10px 16px;border-bottom:1px solid #eee;font:13px/1.5 Arial,sans-serif;color:#555;">
<b>Письмо ${step}${variant ? ' (после разговора)' : ''}${offer ? ` · предложение ${offer}` : ''} · ${locale.toUpperCase()}</b><br>От: ${esc(l.fromName)} &lt;team@erythro.ai&gt;<br>Тема: <b>${esc(l.subject)}</b></div>
${body}</section>`)
  }
}

writeFileSync(
  out,
  `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Audit nurture — preview</title></head>
<body style="margin:0;padding:24px;background:#f4f4f4;"><div style="max-width:680px;margin:0 auto;">
<h1 style="font:600 20px Arial,sans-serif;">Цепочка писем после free-аудита — предпросмотр</h1>
${blocks.join('\n')}</div></body></html>`,
)
console.log('written', out)
