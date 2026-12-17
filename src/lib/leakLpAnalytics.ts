import { ANALYTICS_GA_ID } from '@/lib/analyticsEager'
import { readCampaignConfigParams } from '@/lib/adsConversion'
import { trackLinkedInConversion } from '@/lib/linkedinInsight'
import { logLpFunnel, lpLocale } from '@/lib/lpFunnelLog'

/**
 * GA4 funnel events for the AI-audit landing (ai-audit-{en,ru,he}.erythro.ai, /lp/audit/leak/{locale}).
 *
 * Every event carries `lp: 'ai_audit'` + `lp_locale`, so the landing is separable from the calculator in GA4.
 * GA4 gets these only after the cookie banner is accepted: before that gtag.js is not loaded and the `gtag`
 * stub drops events (AnalyticsBootstrap, PIT-197). Every event is therefore also written to the cookieless
 * first-party log `lp-events` (src/lib/lpFunnelLog.ts) — the source of truth for ad clicks (PIT-193).
 *
 * Events:
 * - `lp_step`        step: form | details | waiting | ready | failed  (`details` = form step 2; ready also sends `report_id`)
 * - `form_start`     first typing in the form (once per page view)
 * - `whatsapp_click` placement: header | faq | result | other
 * - `lp_cta_click`   cta: sample_report | open_report | to_form | nav | report_cta | …
 * - `promo_video`    action: sound_on | sound_off | next | prev | dot | complete; video label
 * - `lang_switch`    lang: en | ru | he — the language picked in the header switch (`lp_locale` = the one left)
 * The lead itself stays `qualify_lead` (lead_source = ai_audit) from trackFreeAuditLead.
 * LinkedIn: `whatsapp_click` also fires the LinkedIn `wa_click` conversion (only after cookie consent).
 * Meta Pixel: `lang_switch` also fires the custom event `LangSwitch` (fbq sends it only after cookie consent).
 */

export type LeakLpEventName = 'lp_step' | 'form_start' | 'whatsapp_click' | 'lp_cta_click' | 'promo_video' | 'lang_switch'

const LP_TAG = 'ai_audit'

/** True on the AI-audit landing (subdomain or internal path). */
export function isLeakLpPage(): boolean {
  return lpLocale() !== ''
}

export function trackLeakLp(name: LeakLpEventName, params: Record<string, string | number | undefined> = {}) {
  logLpFunnel(name, params)
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
  const clean: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') clean[k] = v
  try {
    window.gtag('event', name, {
      send_to: ANALYTICS_GA_ID,
      lp: LP_TAG,
      lp_locale: lpLocale(),
      ...readCampaignConfigParams(),
      ...clean,
    })
  } catch {
    // gtag not ready / blocked
  }
}

/** Header language switch: GA4 + cookieless log (`lang_switch`) and the Meta Pixel custom event `LangSwitch`. */
export function trackLeakLpLangSwitch(lang: string) {
  const from = lpLocale()
  if (!lang || lang === from) return
  trackLeakLp('lang_switch', { lang, placement: 'header' })
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') return
  try {
    window.fbq('trackCustom', 'LangSwitch', { lang, from, lp: LP_TAG })
  } catch {
    // fbq blocked / not loaded
  }
}

/**
 * Report screen: the first WhatsApp click (header, floating button, result blocks) tells the site the
 * client is writing to us — the follow-up letters stop and the team gets a «hot lead» note.
 * Uses the report access key the screen already has. Once per page. Returns a cleanup.
 */
export function bindReportWhatsAppStop(reportId: number, accessKey: string): () => void {
  let sent = false
  const onClick = (e: MouseEvent) => {
    if (sent) return
    const el = (e.target as Element | null)?.closest?.('a')
    const href = el instanceof HTMLAnchorElement ? el.href : ''
    if (!/wa\.me|api\.whatsapp\.com/.test(href)) return
    sent = true
    const body = JSON.stringify({ id: reportId, k: accessKey })
    try {
      if (navigator.sendBeacon?.('/api/audit/report-wa-click', new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return
    } catch {
      // fall through to fetch
    }
    try {
      void fetch('/api/audit/report-wa-click', {
        method: 'POST',
        body,
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      }).catch(() => {})
    } catch {
      // offline / blocked: the IMAP reply check still stops the series later
    }
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}

/** Delegated click tracking for links / buttons inside the landing (`root`). Returns a cleanup. */
export function bindLeakLpClickTracking(root: HTMLElement, sampleHref = ''): () => void {
  const onClick = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest?.('a, button')
    if (!el || !root.contains(el)) return
    if (el.closest('.lk-promo')) return // the video slider reports its own events
    if (el.closest('[data-lang-switch]')) return // the language switch reports `lang_switch` itself
    const explicit = el.getAttribute('data-ga')
    const href = el instanceof HTMLAnchorElement ? el.href : ''
    const label = (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 80)

    if (/wa\.me|api\.whatsapp\.com/.test(href)) {
      const placement = el.closest('header') ? 'header' : el.closest('#faq') ? 'faq' : el.closest('.lk-result') ? 'result' : 'other'
      trackLeakLp('whatsapp_click', { placement, label })
      trackLinkedInConversion('wa_click')
      return
    }
    if (explicit) {
      trackLeakLp('lp_cta_click', { cta: explicit, label })
      return
    }
    if (href.includes('/audit/report/') || /[?&]report=/.test(href)) {
      const sample = Boolean(sampleHref) && href.split('#')[0] === sampleHref.split('#')[0]
      trackLeakLp('lp_cta_click', { cta: sample ? 'sample_report' : 'open_report', label })
      return
    }
    if (el.closest('header') && href.includes('#')) {
      trackLeakLp('lp_cta_click', { cta: 'nav', target: href.split('#')[1], label })
      return
    }
    if (el.closest('.lk-result') && (el.className.toString().includes('lk-btn') || el.className.toString().includes('calc-cta'))) {
      trackLeakLp('lp_cta_click', { cta: 'report_cta', label })
    }
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}
