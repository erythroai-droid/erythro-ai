/** Google Ads / GA4 / Meta IDs — keep in sync with Ads & Events Manager. */
export const ANALYTICS_GA_ID = 'G-F3BTVWGDRS'
export const ANALYTICS_AW_ID = 'AW-18453652197'
export const ANALYTICS_META_PIXEL_ID = '2395401914532727'

declare global {
  interface Window {
    /** Injects gtag.js + Meta Pixel once (no-op if already requested or analytics disabled). */
    __erythroLoadAnalyticsScripts?: () => void
    __ERYTHRO_ANALYTICS_SCRIPTS_REQUESTED__?: boolean
    __ERYTHRO_ANALYTICS_DISABLED__?: boolean
  }
}

/** Load gtag.js + fbevents once. Call only after cookie Accept (PIT-197). */
export function requestAnalyticsScripts(): void {
  if (typeof window === 'undefined') return
  try {
    window.__erythroLoadAnalyticsScripts?.()
  } catch {
    // ignore
  }
}
