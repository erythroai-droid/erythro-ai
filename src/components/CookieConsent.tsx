'use client'

import React, { useEffect, useRef, useState } from 'react'
import LocaleLink from './LocaleLink'
import { useSiteContent } from './SiteContentProvider'
import { logLpFunnel } from '@/lib/lpFunnelLog'
import {
  clearAnalyticsCookies,
  getConsentValue,
  CONSENT_OPEN_EVENT,
  setConsentValue,
  type ConsentValue,
} from '@/lib/privacyConsent'

/** CSS custom property with the visible cookie bar height (`0px`/unset when hidden). */
export const COOKIE_BAR_HEIGHT_VAR = '--cookie-consent-h'

interface CookieConsentProps {
  locale: string
  theme: 'light' | 'dark'
  /**
   * Absolute URL (e.g. https://erythro.ai/privacy) on ads LPs — avoids Next.js
   * soft-nav / RSC prefetch on the LP host and CSP connect-src issues.
   */
  privacyHref?: string
}

export default function CookieConsent({ locale, theme, privacyHref = '/privacy' }: CookieConsentProps) {
  const translations = useSiteContent().cookieConsent
  const [visible, setVisible] = useState(false)

  const t = (field?: Record<string, string> | null) => field?.[locale] || field?.en || ''

  useEffect(() => {
    if (!getConsentValue()) {
      setVisible(true)
      // Cookieless landing log (no-op outside ai-audit-*): shown → accepted / declined / no answer.
      logLpFunnel('cookie_banner', { action: 'shown' })
    }

    const onOpen = () => setVisible(true)
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, onOpen)
  }, [])

  // Publish the bar's real height as `--cookie-consent-h` on <html> while it is shown, so
  // floating launchers (AI consultant, LP WhatsApp FAB) sit above it instead of covering
  // the Accept button (PIT-185). Removed when the bar closes → launchers drop back.
  // The same height goes to scroll-padding-bottom: a focused field never ends up under the bar.
  const barRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = barRef.current
    if (!visible || !el) return
    const root = document.documentElement
    const publish = () => {
      const height = `${Math.ceil(el.getBoundingClientRect().height)}px`
      root.style.setProperty(COOKIE_BAR_HEIGHT_VAR, height)
      root.style.scrollPaddingBottom = height
    }
    publish()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    observer?.observe(el)
    return () => {
      observer?.disconnect()
      root.style.removeProperty(COOKIE_BAR_HEIGHT_VAR)
      root.style.scrollPaddingBottom = ''
    }
  }, [visible])

  const handleConsent = (value: ConsentValue) => {
    logLpFunnel('cookie_banner', { action: value })
    setConsentValue(value)
    if (value === 'declined') {
      clearAnalyticsCookies()
    }
    setVisible(false)
  }

  if (!visible) return null

  const linkClass =
    theme === 'light'
      ? 'text-coal-900 underline underline-offset-2 decoration-coal-900/30 transition-colors hover:text-erythro-500 hover:decoration-erythro-500'
      : 'text-gold-500 underline underline-offset-2 decoration-gold-500/40 transition-colors hover:text-gold-100 hover:decoration-gold-100'

  const privacyLabel = t(
    translations.privacyLink || { en: 'Privacy Policy', ru: 'Конфиденциальность', he: 'מדיניות פרטיות' },
  )

  // Accept and Decline look the same on purpose: consent must be a free choice (no dark pattern).
  const buttonClass = `inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-full border px-5 py-2 text-center text-[14px] font-medium leading-[1.5] transition-colors duration-300 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-erythro-500 sm:min-w-[132px] sm:flex-none ${
    theme === 'light'
      ? 'border-coal-900 bg-white text-coal-900 hover:bg-coal-900/5'
      : 'border-gold-500 bg-transparent text-gold-500 hover:bg-gold-500/15'
  }`

  return (
    <div
      ref={barRef}
      data-cookie-consent=""
      className="fixed inset-x-0 bottom-0 z-[60] w-full pointer-events-none"
      role="region"
      aria-label={
        locale === 'ru'
          ? 'Согласие на использование cookie'
          : locale === 'he'
            ? 'הסכמה לקובצי Cookie'
            : 'Cookie consent'
      }
    >
      <div
        className={`pointer-events-auto w-full border-t pb-[max(10px,env(safe-area-inset-bottom,0px))] pe-4 ps-4 pt-[10px] backdrop-blur-md sm:pe-6 sm:ps-6 ${
          theme === 'light'
            ? 'border-coal-900/20 bg-white text-coal-900 shadow-[0_-8px_32px_0_rgba(13,13,13,0.14)]'
            : 'border-white/20 bg-coal-900/95 text-gold-100 shadow-[0_-8px_32px_0_rgba(0,0,0,0.5)]'
        }`}
      >
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
          <p className="m-0 min-w-0 flex-1 text-[13px] leading-[1.5]">
            <span className="lg:hidden">
              {t(translations.messageCompact || translations.message)}{' '}
            </span>
            <span className="hidden lg:inline">{t(translations.message)} </span>
            {/^https?:\/\//i.test(privacyHref) ? (
              <a
                href={privacyHref}
                className={linkClass}
                target="_blank"
                rel="noopener noreferrer"
              >
                {privacyLabel}
              </a>
            ) : (
              <LocaleLink href={privacyHref} className={linkClass}>
                {privacyLabel}
              </LocaleLink>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button type="button" onClick={() => handleConsent('declined')} className={buttonClass}>
              {t(translations.decline)}
            </button>
            <button type="button" onClick={() => handleConsent('accepted')} className={buttonClass}>
              {t(translations.accept)}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
