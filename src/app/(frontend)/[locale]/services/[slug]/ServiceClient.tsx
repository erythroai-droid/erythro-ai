'use client'

import React, { useMemo, useState } from 'react'
import Navbar from '@/components/Navbar'
import FooterSection from '@/components/FooterSection'
import { AccessibilityPanel } from '@/components/accessibility'
import CookieConsent from '@/components/CookieConsent'
import { SiteContentProvider } from '@/components/SiteContentProvider'
import { ContactModalProvider } from '@/components/ContactModal'
import ServiceHero from '@/components/services/ServiceHero'
import ServiceBody from '@/components/services/ServiceBody'
import ScrollSideButton from '@/components/portfolio/ScrollSideButton'
import LetsTalkSection from '@/components/LetsTalkSection'
import ChatButton from '@/components/ChatButton'
import type { SiteContent } from '@/lib/defaultContent'
import { tLocale, type ServicePage } from '@/lib/servicePages'
import { getPageFaq } from '@/lib/pageFaq'
import FaqJsonLd from '@/components/FaqJsonLd'
import PageFaqSection from '@/components/PageFaqSection'
import { useSitePrefs } from '@/hooks/useSitePrefs'
import { absoluteLocaleUrl, type SiteLocale } from '@/lib/localePath'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erythro.ai'

interface ServiceClientProps {
  initialLocale: string
  initialTheme?: 'light' | 'dark'
  /** ISR pages: hydrate locale/theme from storage after mount (no SSR cookies). */
  clientHydratePrefs?: boolean
  /** `/ru/…`, `/he/…` (LOCALE_ROUTES): SSR + UI in the URL language, never overridden. */
  pathLocale?: 'ru' | 'he'
  content: SiteContent
  service: ServicePage
  relatedCases?: Array<{ slug: string; title: Record<string, string>; locales?: SiteLocale[] }>
}

export default function ServiceClient({
  initialLocale,
  initialTheme,
  clientHydratePrefs,
  pathLocale,
  content,
  service,
  relatedCases = [],
}: ServiceClientProps) {
  const a11yTranslations = content.accessibility
  const pageFaq = service.faq ?? getPageFaq(service.slug)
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
  /** FAQ `@id` = URL of this page version (`brandSchema`: id must match the page URL). */
  const pageUrl = absoluteLocaleUrl(pathLocale ?? 'en', `/services/${service.slug}`, SITE_URL)
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false)

  const pickA11y = (field?: Record<string, string> | null) =>
    (field && (field[locale] || field.en)) || ''
  const serviceTitle = tLocale(service.title, locale)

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
      { id: 'service-hero', label: serviceTitle },
      { id: 'service-body', label: pickA11y(a11yTranslations.screenReaderDetails) },
      ...(pageFaq
        ? [{ id: 'page-faq', label: tLocale(pageFaq.title, locale) }]
        : []),
      { id: 'contacts', label: pickA11y(a11yTranslations.screenReaderContacts) },
      { id: 'footer', label: pickA11y(a11yTranslations.screenReaderFooter) },
    ],
    [locale, pageFaq, serviceTitle],
  )

  const scrollSectionIds = useMemo(
    () =>
      pageFaq
        ? ['service-hero', 'service-body', 'page-faq', 'contacts', 'footer']
        : ['service-hero', 'service-body', 'contacts', 'footer'],
    [pageFaq],
  )

  return (
    <SiteContentProvider value={content}>
      <ContactModalProvider locale={locale}>
        <div
          dir={locale === 'he' ? 'rtl' : 'ltr'}
          className={`min-h-screen font-sans transition-colors duration-500 bg-primary text-main ${
            locale === 'he' ? 'font-sans' : ''
          }`}
        >
          <Navbar
            currentLocale={locale}
            setLocale={setLocale}
            theme={theme}
            setTheme={setTheme}
            onOpenAccessibility={() => setIsAccessibilityOpen(true)}
            forceBurger
          />

          <div className="relative z-10 lg:contents">
            <ServiceHero service={service} />
          </div>

          <div className="relative z-20 -mt-8 max-lg:overflow-hidden max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
            <ServiceBody
              service={service}
              locale={locale}
              theme={theme}
              relatedCases={relatedCases}
            />
          </div>

          {pageFaq ? (
            <div className="relative z-[28] -mt-8 max-lg:overflow-hidden max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
              <FaqJsonLd
                items={pageFaq.items}
                locale={locale}
                id={`${pageUrl}#faq`}
              />
              <PageFaqSection block={pageFaq} locale={locale} theme={theme} />
            </div>
          ) : null}

          <div className="relative z-30 -mt-8 max-lg:overflow-hidden max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lg:mt-0 lg:contents">
            <LetsTalkSection locale={locale} variant="simple" />
          </div>

          <ScrollSideButton locale={locale} theme={theme} sectionIds={scrollSectionIds} />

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
