'use client'

import React, { useMemo, useState } from 'react'
import Navbar from '@/components/Navbar'
import FooterSection from '@/components/FooterSection'
import { AccessibilityPanel } from '@/components/accessibility'
import CookieConsent from '@/components/CookieConsent'
import { SiteContentProvider } from '@/components/SiteContentProvider'
import { ContactModalProvider } from '@/components/ContactModal'
import LetsTalkSection from '@/components/LetsTalkSection'
import ChatButton from '@/components/ChatButton'
import HeaderChipStrip from '@/components/HeaderChipStrip'
import AuditBody from '@/components/audit/AuditBody'
import type { SiteContent } from '@/lib/defaultContent'
import type { AuditPageContent } from '@/lib/auditPage'
import { getPageFaq } from '@/lib/pageFaq'
import FaqJsonLd from '@/components/FaqJsonLd'
import WebApplicationJsonLd from '@/components/WebApplicationJsonLd'
import PageFaqSection from '@/components/PageFaqSection'
import { tAudit } from '@/lib/auditPage'
import { tLocale } from '@/lib/servicePages'
import { useSitePrefs } from '@/hooks/useSitePrefs'
import { absoluteLocaleUrl } from '@/lib/localePath'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'
const AUDIT_FAQ = getPageFaq('audit')

interface AuditClientProps {
  initialLocale: string
  initialTheme?: 'light' | 'dark'
  /** ISR pages: hydrate locale/theme from storage after mount (no SSR cookies). */
  clientHydratePrefs?: boolean
  /** `/ru/audit`, `/he/audit` (LOCALE_ROUTES): SSR + UI in the URL language, never overridden. */
  pathLocale?: 'ru' | 'he'
  content: SiteContent
  auditPageContent: AuditPageContent
}

export default function AuditClient({
  initialLocale,
  initialTheme,
  clientHydratePrefs,
  pathLocale,
  content,
  auditPageContent,
}: AuditClientProps) {
  const a11yTranslations = content.accessibility
  const auditFaq = auditPageContent.faq ?? AUDIT_FAQ
  const { locale, setLocale, theme, setTheme } = useSitePrefs(
    initialLocale,
    'dark',
    initialTheme,
    pathLocale
      ? { pathLocale }
      : clientHydratePrefs
        ? { clientHydratePrefs: true }
        : undefined,
  )
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false)
  /** URL of this language version — JSON-LD `@id`s follow the URL, not the UI language. */
  const pageUrl = absoluteLocaleUrl(pathLocale ?? 'en', '/audit', SITE_URL)

  const pickA11y = (field?: Record<string, string> | null) =>
    (field && (field[locale] || field.en)) || ''

  const a11yLabels = useMemo(
    () => ({
      title: pickA11y(a11yTranslations.title),
      reset: pickA11y(a11yTranslations.reset),
      poweredBy: pickA11y(a11yTranslations.poweredBy),
      statementLink: pickA11y(a11yTranslations.statementLink),
      closeLabel: pickA11y(a11yTranslations.closeLabel),
      screenReaderEnabled: pickA11y(a11yTranslations.screenReaderEnabled),
      biggerText: pickA11y(a11yTranslations.biggerText),
      dyslexia: pickA11y(a11yTranslations.dyslexia),
      contrast: pickA11y(a11yTranslations.contrast),
      monochrome: pickA11y(a11yTranslations.monochrome),
      highlightLinks: pickA11y(a11yTranslations.highlightLinks),
      pauseAnimations: pickA11y(a11yTranslations.pauseAnimations),
      spacing: pickA11y(a11yTranslations.spacing),
      cursor: pickA11y(a11yTranslations.cursor),
      keyboardNavigation: pickA11y(a11yTranslations.keyboardNavigation),
      screenReader: pickA11y(a11yTranslations.screenReader),
    }),
    [locale],
  )

  const a11yTargets = useMemo(
    () => [
      { id: 'audit-page', label: pickA11y(a11yTranslations.screenReaderDetails) },
      ...(auditFaq ? [{ id: 'page-faq', label: tLocale(auditFaq.title, locale) }] : []),
      { id: 'contacts', label: pickA11y(a11yTranslations.screenReaderContacts) },
      { id: 'footer', label: pickA11y(a11yTranslations.screenReaderFooter) },
    ],
    [locale, auditFaq],
  )

  return (
    <SiteContentProvider value={content}>
      <ContactModalProvider locale={locale}>
        <div
          dir={locale === 'he' ? 'rtl' : 'ltr'}
          className={`relative min-h-screen font-sans transition-colors duration-500 ${
            theme === 'light' ? 'bg-gold-100' : 'bg-coal-900'
          }`}
        >
          <div className="relative z-10 lg:contents">
            <HeaderChipStrip page="legal" />
          </div>
          <Navbar
            currentLocale={locale}
            setLocale={setLocale}
            theme={theme}
            setTheme={setTheme}
            onOpenAccessibility={() => setIsAccessibilityOpen(true)}
            forceBurger
            headerContrast="auto"
          />

          <div className="relative z-20 -mt-8 max-lg:overflow-clip max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
            <AuditBody locale={locale} theme={theme} page={auditPageContent} />
          </div>

          <WebApplicationJsonLd
            name={`${tAudit(auditPageContent.title, locale)} | Erythro.ai`}
            description={tAudit(auditPageContent.metaDescription, locale)}
            locale={locale}
            url={pageUrl}
            id={`${pageUrl}#app`}
          />

          {auditFaq ? (
            <div className="relative z-[28] -mt-8 max-lg:overflow-hidden max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
              <FaqJsonLd items={auditFaq.items} locale={locale} id={`${pageUrl}#faq`} />
              <PageFaqSection block={auditFaq} locale={locale} theme={theme} />
            </div>
          ) : null}

          <div className="relative z-30 -mt-8 max-lg:overflow-hidden max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
            <LetsTalkSection locale={locale} variant="simple" />
          </div>

          <div className="relative z-40 -mt-8 max-lg:overflow-hidden max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
            <FooterSection locale={locale} theme={theme} pinSpacer={false} />
          </div>

          <AccessibilityPanel
            isOpen={isAccessibilityOpen}
            onClose={() => setIsAccessibilityOpen(false)}
            labels={a11yLabels}
            screenReaderTargets={a11yTargets}
            rtl={locale === 'he'}
            showPoweredBy
          />

          <CookieConsent locale={locale} theme={theme} />
          <ChatButton locale={locale} theme={theme} />
        </div>
      </ContactModalProvider>
    </SiteContentProvider>
  )
}
