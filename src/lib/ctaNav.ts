import { getSectionElement } from '@/lib/domSection'
import { routeHrefForPathname } from '@/lib/localeRoutes'

/** Opens the site contact modal instead of navigating. */
export const CONTACT_MODAL_HREF = '#contact-modal'

export function isContactModalHref(href: string | null | undefined): boolean {
  const v = (href || '').trim().toLowerCase()
  return v === CONTACT_MODAL_HREF || v === 'contact-modal' || v === 'modal'
}

/**
 * Next `<Link href="order/…">` is page-relative (`/audit/order/…` → 404).
 * CMS sometimes stores audit CTAs without a leading slash.
 */
export function normalizeCtaHref(href: string | null | undefined): string {
  const raw = (href || '').trim()
  if (!raw) return ''
  if (
    raw.startsWith('/') ||
    raw.startsWith('#') ||
    raw.startsWith('mailto:') ||
    raw.startsWith('tel:') ||
    raw.startsWith('sms:') ||
    raw.startsWith('//') ||
    /^[a-z][a-z0-9+.-]*:/i.test(raw)
  ) {
    return raw
  }
  return `/${raw}`
}

function signalNavStart() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event('erythro:nav-start'))
}

/**
 * Navigate to a CTA href (hash scroll on the home page, otherwise full navigation).
 * Returns true if handled.
 */
export function navigateCtaHref(
  href: string,
  opts?: {
    openContact?: (source?: 'contact' | 'order') => void
    /** Scroll/pin helpers for in-page anchors (navbar-style). */
    onHash?: (hash: string) => void
  },
): boolean {
  const raw = (href || '').trim()
  if (!raw || raw === '#') return false

  if (isContactModalHref(raw)) {
    opts?.openContact?.()
    return true
  }

  if (raw.startsWith('#')) {
    if (opts?.onHash) {
      opts.onHash(raw)
      return true
    }
    const id = raw.slice(1)
    const el = getSectionElement(id) || document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
      return true
    }
    return false
  }

  if (/^https?:\/\//i.test(raw) || raw.startsWith('mailto:') || raw.startsWith('tel:')) {
    signalNavStart()
    window.location.assign(raw)
    return true
  }

  signalNavStart()
  // Same URL language when that URL is live (`/#x` → `/ru#x` on /ru); otherwise EN as before.
  window.location.assign(routeHrefForPathname(window.location.pathname, normalizeCtaHref(raw)))
  return true
}
