'use client'

import React, { useEffect, useRef, useState } from 'react'
import LocaleLink from '@/components/LocaleLink'
import { BorderBeam } from 'border-beam'
import Button from '@/components/Button'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { homeAiAudit as homeAiAuditFallback } from '@/translations'
import { useSiteContent } from '@/components/SiteContentProvider'
import {
  auditPage,
  tAudit,
  type AuditPageContent,
  type AuditTabId,
} from '@/lib/auditPage'
import { currencySymbol } from '@/lib/orderPlans'
import { auditSampleReportHref, auditSampleReportLabel } from '@/lib/auditSampleReports'
import { buildLeakLpSampleReportUrl, freeAuditCtaHref, freeAuditLpUrl } from '@/lib/auditLp'
import { isContactModalHref, navigateCtaHref, normalizeCtaHref } from '@/lib/ctaNav'
import { useContactModal } from '@/components/ContactModal'

function AuditSampleReportLink({
  planSlug,
  href: hrefOverride,
  locale,
  isLight,
  className = '',
  compact = false,
}: {
  planSlug: string
  /** Explicit sample URL (e.g. the AI-audit landing demo) instead of the plan sample. */
  href?: string
  locale: string
  isLight: boolean
  className?: string
  /** Smaller single-line label for pricing cards. */
  compact?: boolean
}) {
  const href =
    hrefOverride ||
    (planSlug === 'audit-free'
      ? buildLeakLpSampleReportUrl(locale)
      : auditSampleReportHref(planSlug, locale))
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex max-w-full items-center font-medium underline decoration-from-font underline-offset-4 transition-colors ${
        compact ? 'gap-1 text-[11px] leading-4 tracking-[0.01em]' : 'gap-1.5 text-sm leading-6'
      } ${
        isLight
          ? 'text-erythro-500 hover:text-erythro-600'
          : 'text-gold-500 hover:text-gold-400'
      } ${className}`}
    >
      <span className={compact ? 'whitespace-nowrap' : 'min-w-0 break-words'}>
        {auditSampleReportLabel(locale)}
      </span>
      <svg
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden
        className={`shrink-0 ${compact ? 'size-3' : 'size-3.5'}`}
      >
        <path
          d="M5 3.5h7.5V11M12.5 3.5 3.5 12.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  )
}

function auditPricingSampleSlug(plan: { id: string; ctaHref?: string; slug?: string }): string | null {
  if (typeof plan.slug === 'string' && plan.slug.startsWith('audit-')) return plan.slug
  const fromCta =
    typeof plan.ctaHref === 'string'
      ? plan.ctaHref.match(/\/order\/(audit-[a-z0-9-]+)/)?.[1]
      : undefined
  if (fromCta) return fromCta
  if (plan.id === 'free' || plan.id === 'diagnostic' || plan.id === 'pro') {
    return `audit-${plan.id}`
  }
  return null
}

/** Prefills the contact modal when Manual pricing CTA opens the engineer form. */
const MANUAL_AUDIT_CONTACT_DRAFT: Record<string, string> = {
  en: 'I am interested in the Manual AI Audit (₪2,490). Please schedule a scoping call — audit after payment.',
  ru: 'Интересует ручной AI-аудит (Manual, ₪2 490). Нужен созвон для согласования объёма — аудит после оплаты.',
  he: 'מתעניין/ת בביקורת AI ידנית (Manual, ₪2,490). אשמח לשיחת היקף — הביקורת אחרי תשלום.',
}

const AuditPageContext = React.createContext<AuditPageContent>(auditPage)

function useAuditPage(): AuditPageContent {
  return React.useContext(AuditPageContext)
}
if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger)
}

interface AuditBodyProps {
  locale: string
  theme?: 'light' | 'dark'
  /** CMS-backed copy; falls back to static auditPage */
  page?: AuditPageContent
}

const TAB_ORDER: AuditTabId[] = ['audit', 'how', 'pricing']

const AUDIT_BEAM_STYLE = {
  '--pulse-glow-boost': 1.45,
  '--beam-glow-brightness': 1.15,
} as React.CSSProperties

const AUDIT_BEAM_PROPS = {
  size: 'pulse-outside' as const,
  colorVariant: 'colorful' as const,
  strength: 0.7,
  duration: 2.2,
  className: 'w-full overflow-visible',
  style: AUDIT_BEAM_STYLE,
}

function AuditFormShell({ isLight, children }: { isLight: boolean; children: React.ReactNode }) {
  const card = (
    <div
      className={`relative z-[1] rounded-[20px] border p-5 sm:p-8 lg:p-10 ${
        isLight
          ? 'bg-white [border-color:color-mix(in_oklab,var(--color-coal-900)_10%,transparent)]'
          : 'border-white/10 bg-coal-500'
      }`}
    >
      {children}
    </div>
  )
  if (isLight) return card
  return (
    <div className="audit-beam-hue overflow-visible p-4 -m-4">
      <BorderBeam {...AUDIT_BEAM_PROPS} theme="dark">
        {card}
      </BorderBeam>
    </div>
  )
}

export default function AuditBody({ locale, theme = 'dark', page = auditPage }: AuditBodyProps) {
  const [activeTab, setActiveTab] = useState<AuditTabId>('audit')
  const formRef = useRef<HTMLDivElement | null>(null)

  const isLight = theme === 'light'
  const title = tAudit(page.title, locale)

  const bodyTone = isLight ? 'text-coal-900/85' : 'text-white/80'
  const headingTone = isLight ? 'text-coal-900' : 'text-white'
  const accentTone = isLight ? 'text-gold-900' : 'text-gold-500'
  const cardClass = isLight
    ? 'border-coal-900/10 bg-white/70'
    : 'border-white/10 bg-white/[0.04]'

  const goToForm = () => {
    setActiveTab('audit')
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // Let’s Talk / Footer pins cache start positions. Tab panels differ a lot in
  // height — without a refresh the pin keeps the short-form measurements and
  // Let’s Talk covers “How it works” / pricing copy.
  useEffect(() => {
    const timer = window.setTimeout(() => ScrollTrigger.refresh(), 50)
    return () => window.clearTimeout(timer)
  }, [activeTab, locale, theme])

  return (
    <AuditPageContext.Provider value={page as AuditPageContent}>
    <section
      id="audit-page"
      data-menu-contrast={isLight ? 'light' : 'dark'}
      className={`relative z-20 w-full shadow-[0_-12px_30px_rgba(0,0,0,0.28)] ${
        isLight ? 'solution-light-bg text-coal-900' : 'dark-gradient-bg text-white'
      }`}
    >
      <div className="solution-section-noise absolute inset-0 z-[1] pointer-events-none" aria-hidden />

      <div className="relative z-10 mx-auto flex w-full max-w-[1170px] flex-col gap-10 px-[30px] py-12 md:gap-12 md:py-16 lg:gap-14 lg:py-20">
        <header className="flex w-full flex-col items-center gap-4">
          <h1 className="m-0 text-center font-sans text-[28px] font-extralight uppercase tracking-[0.08em] md:text-[40px] md:tracking-[0.1em]">
            <span className="text-erythro-500">{title.charAt(0)}</span>
            <span className={headingTone}>{title.slice(1)}</span>
          </h1>
        </header>

        <div
          role="tablist"
          aria-label={title}
          className={`flex flex-wrap gap-2 rounded-[40px] border p-1.5 ${cardClass}`}
        >
          {TAB_ORDER.map((tabId) => {
            const selected = activeTab === tabId
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                id={`audit-tab-${tabId}`}
                aria-selected={selected}
                aria-controls={`audit-panel-${tabId}`}
                onClick={() => setActiveTab(tabId)}
                className={`flex-1 min-w-[120px] cursor-pointer rounded-[32px] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors duration-300 ${
                  selected
                    ? 'bg-erythro-500 text-white shadow-[0_3px_16px_0_rgba(229,36,33,0.35)]'
                    : isLight
                      ? 'text-coal-900/70 hover:text-coal-900'
                      : 'text-white/70 hover:text-white'
                }`}
              >
                {tAudit(page.tabs[tabId], locale)}
              </button>
            )
          })}
        </div>

        <div ref={formRef}>
          {activeTab === 'audit' ? (
            <AuditFreePanel locale={locale} isLight={isLight} />
          ) : null}

          {activeTab === 'how' ? (
            <AuditHowPanel
              locale={locale}
              isLight={isLight}
              bodyTone={bodyTone}
              headingTone={headingTone}
              accentTone={accentTone}
            />
          ) : null}

          {activeTab === 'pricing' ? (
            <AuditPricingPanel
              locale={locale}
              bodyTone={bodyTone}
              headingTone={headingTone}
              accentTone={accentTone}
              isLight={isLight}
              onRequestAudit={goToForm}
            />
          ) : null}
        </div>
      </div>

      <div className="h-[calc(30px+2rem)] w-full shrink-0 lg:hidden" aria-hidden />
    </section>
    </AuditPageContext.Provider>
  )
}

type ProofSlide = (typeof homeAiAuditFallback.proofSlides)[number]

function useCountUp(target: number, durationMs = 1100) {
  const [value, setValue] = useState(target)
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion || target <= 0) {
      setValue(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs)
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, durationMs])
  return value
}

function CountUpNumber({ target }: { target: number }) {
  return <>{useCountUp(target)}</>
}

/** Same slides as the home AI Visibility carousel, without the gradient beam. */
function AuditProofCarousel({
  slides,
  label,
  t,
  isLight,
  numberTone,
  bodyTone,
  textTone,
  hairline,
}: {
  slides: readonly ProofSlide[]
  label: string
  t: (field?: Record<string, string> | null) => string
  isLight: boolean
  numberTone: string
  bodyTone: string
  textTone: string
  hairline: string
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || slides.length < 2) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 4200)
    return () => window.clearInterval(id)
  }, [paused, slides.length])

  return (
    <div
      className={`flex h-[340px] w-full flex-col rounded-[16px] border px-6 py-7 sm:h-[360px] sm:px-8 ${hairline} ${
        isLight ? 'bg-white' : 'bg-white/[0.03]'
      }`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
      }}
    >
      {label ? (
        <p className={`m-0 shrink-0 text-[11px] font-medium uppercase tracking-[3.2px] ${bodyTone}`}>
          {label}
        </p>
      ) : null}

      <div className="relative min-h-0 flex-1">
        {slides.map((item, i) => {
          const active = i === index
          return (
            <div
              key={i}
              aria-hidden={!active}
              className={`absolute inset-0 flex flex-col items-center justify-center gap-3 text-center transition-opacity duration-300 ease-out ${
                active ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <p
                dir="ltr"
                className={`m-0 flex w-full items-start justify-center font-bold leading-none tracking-[-2px] ${numberTone}`}
              >
                <span className="relative inline-block text-[64px] tabular-nums md:text-[76px]">
                  {active ? <CountUpNumber target={item.value} /> : item.value}
                  {t(item.suffix) ? (
                    <span className="absolute bottom-[0.55em] start-full ms-0.5 text-[26px] leading-none md:text-[30px]">
                      {t(item.suffix)}
                    </span>
                  ) : null}
                </span>
              </p>
              <p className={`m-0 max-w-[18rem] text-[15px] font-light leading-[1.5] ${bodyTone}`}>
                {t(item.support)}
              </p>
              <p className={`m-0 max-w-[20rem] text-[18px] font-medium leading-[1.4] md:text-[19px] ${textTone}`}>
                {t(item.impact)}
              </p>
              <p className={`m-0 flex items-center justify-center gap-2 text-[15px] font-medium ${textTone}`}>
                <span className="inline-block size-2 shrink-0 rounded-full bg-erythro-500" aria-hidden />
                {t(item.ask)}
              </p>
            </div>
          )
        })}
      </div>

      <div className="flex shrink-0 items-center justify-center gap-2 pt-1" role="tablist" aria-label={label}>
        {slides.map((_, i) => {
          const selected = i === index
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={`${i + 1} / ${slides.length}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                selected
                  ? 'w-6 bg-erythro-500'
                  : isLight
                    ? 'w-1.5 bg-coal-900/20 hover:bg-coal-900/40'
                    : 'w-1.5 bg-white/25 hover:bg-white/45'
              }`}
            />
          )
        })}
      </div>
    </div>
  )
}

/** Free tab: no form — what the free audit shows (same copy as the home AI Visibility block) + CTA to the landing. */
function AuditFreePanel({ locale, isLight }: { locale: string; isLight: boolean }) {
  const auditPage = useAuditPage()
  const fromCms = useSiteContent().homeAiAudit
  const copy = {
    ...homeAiAuditFallback,
    ...fromCms,
    proofSlides: fromCms?.proofSlides?.length ? fromCms.proofSlides : homeAiAuditFallback.proofSlides,
  }
  const t = (field?: Record<string, string> | null) => (field && (field[locale] || field.en)) || ''
  const body = t(copy.body)
  const accent = t(copy.bodyAccent)
  const accentAt = accent ? body.indexOf(accent) : -1

  const mutedTone = isLight ? 'text-coal-900/55' : 'text-[#8a8a8a]'
  const textTone = isLight ? 'text-coal-900' : 'text-white'
  const bodyTone = isLight ? 'text-coal-900/80' : 'text-[#b9b9b9]'
  const numberTone = isLight ? 'text-coal-900' : 'text-gold-500'
  const hairline = isLight ? 'border-coal-900/10' : 'border-white/10'

  return (
    <div
      role="tabpanel"
      id="audit-panel-audit"
      aria-labelledby="audit-tab-audit"
      className="w-full"
    >
      <AuditFormShell isLight={isLight}>
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 xl:gap-16">
          <div className="flex flex-col gap-5 lg:pe-2">
            <h2
              className={`m-0 font-sans text-xl font-medium uppercase tracking-[0.08em] md:text-2xl lg:text-[1.75rem] lg:leading-tight ${
                isLight ? 'text-coal-900' : 'text-gold-500'
              }`}
            >
              {tAudit(auditPage.form.heading, locale)}
            </h2>

            <div className="flex flex-col gap-1">
              <p className={`m-0 text-[22px] font-extralight leading-tight md:text-[28px] ${mutedTone}`}>
                {t(copy.headlineMuted)}
              </p>
              <p className={`m-0 text-[26px] font-light leading-tight md:text-[34px] ${textTone}`}>
                {t(copy.headlineEmph)}
              </p>
            </div>

            <p className={`m-0 font-sans text-base font-light leading-[1.7] ${bodyTone}`}>
              {accentAt < 0 ? (
                body
              ) : (
                <>
                  {body.slice(0, accentAt)}
                  <strong className={`font-normal ${isLight ? 'text-gold-900' : 'text-gold-200'}`}>
                    {accent}
                  </strong>
                  {body.slice(accentAt + accent.length)}
                </>
              )}
            </p>

            <div className="flex flex-col items-start gap-3 pt-1">
              <Button
                variant={isLight ? 'light-outline' : 'dark-outline'}
                showArrow
                type="button"
                onClick={() => window.location.assign(freeAuditLpUrl(locale))}
              >
                {t(copy.ctaLabel)}
              </Button>
              <p className="m-0 text-[12px] font-light leading-[18px] tracking-[1.2px] text-gold-800">
                {t(copy.ctaMicro)}
              </p>
            </div>

            <p className="m-0 text-sm leading-6">
              <AuditSampleReportLink
                planSlug="audit-free"
                href={buildLeakLpSampleReportUrl(locale)}
                locale={locale}
                isLight={isLight}
              />
            </p>
          </div>

          <AuditProofCarousel
            slides={copy.proofSlides}
            label={t(copy.proofLabel)}
            t={t}
            isLight={isLight}
            numberTone={numberTone}
            bodyTone={bodyTone}
            textTone={textTone}
            hairline={hairline}
          />
        </div>
      </AuditFormShell>
    </div>
  )
}


function howSurfaceClass(isLight: boolean, featured = false) {
  if (featured) {
    return 'bg-erythro-600 shadow-[0_5px_50px_0_rgba(13,13,13,0.3)] hover:shadow-[0_10px_44px_0_rgba(13,13,13,0.38)]'
  }
  return isLight
    ? 'border border-white bg-white shadow-card-services hover:shadow-[0_8px_26px_0_rgba(13,13,13,0.22)]'
    : 'border border-gold-500 bg-[#1E1E1E] hover:shadow-[0_8px_26px_0_rgba(0,0,0,0.45)]'
}

function howNameBarClass(isLight: boolean, featured = false) {
  if (featured) return 'bg-white text-erythro-500'
  return isLight ? 'bg-coal-900 text-white' : 'bg-gold-500 text-coal-900'
}

function HowStepsTrack({ count }: { count: number }) {
  return (
    <div className="relative w-full py-1" aria-hidden>
      <div className="pointer-events-none absolute start-[16.666%] end-[16.666%] top-1/2 h-px -translate-y-1/2 bg-gold-500" />
      <ol className="relative m-0 grid list-none grid-cols-3 justify-items-center p-0">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="flex justify-center">
            <span
              dir="ltr"
              className="relative z-[1] flex size-11 items-center justify-center rounded-full border border-gold-500 bg-erythro-500 text-sm font-bold tracking-[0.06em] text-white shadow-[0_3px_16px_0_rgba(229,36,33,0.35)]"
            >
              {String(index + 1).padStart(2, '0')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function AuditHowPanel({
  locale,
  isLight,
  bodyTone,
  headingTone,
  accentTone,
}: {
  locale: string
  isLight: boolean
  bodyTone: string
  headingTone: string
  accentTone: string
}) {
  const auditPage = useAuditPage()
  const { how } = auditPage

  return (
    <div
      role="tabpanel"
      id="audit-panel-how"
      aria-labelledby="audit-tab-how"
      className="flex flex-col gap-10 md:gap-12"
    >
      <div className="flex w-full flex-col gap-5">
        <div className="flex w-full flex-col gap-3">
          <p className={`m-0 text-[11px] font-bold uppercase tracking-[0.18em] ${accentTone}`}>
            {tAudit(how.kicker, locale)}
          </p>
          <h2 className={`m-0 w-full font-sans text-2xl font-normal leading-[1.5] tracking-[0.04em] md:text-3xl ${headingTone}`}>
            {tAudit(how.heroTitle, locale)}
          </h2>
          <p className={`m-0 w-full font-sans text-base font-light leading-7 md:text-lg ${bodyTone}`}>
            {tAudit(how.heroIntro, locale)}
          </p>
        </div>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {how.stats.map((stat) => (
            <li
              key={stat.en}
              className={`rounded-[40px] px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] ${
                isLight ? 'bg-coal-900 text-white' : 'bg-gold-500 text-coal-900'
              }`}
            >
              {tAudit(stat, locale)}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-6">
        <h3 className={`m-0 font-sans text-xl font-normal leading-[1.5] tracking-[0.04em] md:text-2xl ${headingTone}`}>
          {tAudit(how.stepsHeading, locale)}
        </h3>
        <HowStepsTrack count={how.steps.length} />
        <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
          {how.steps.map((step) => (
            <li
              key={step.label.en}
              className="rounded-[10px] border border-gold-500 bg-coal-900 p-6 pb-11 md:p-8 md:pb-[52px]"
            >
              <h4 className="m-0 mb-3 font-sans text-[24px] font-semibold leading-[1.5] tracking-normal text-gold-500">
                {tAudit(step.title, locale)}
              </h4>
              <p className="m-0 text-base font-light leading-7 text-white/80">
                {tAudit(step.body, locale)}
              </p>
              <span className="sr-only">{tAudit(step.label, locale)}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex max-w-3xl flex-col gap-3">
          <h3 className={`m-0 font-sans text-xl font-normal leading-[1.5] tracking-[0.04em] md:text-2xl ${headingTone}`}>
            {tAudit(how.methodologyTitle, locale)}
          </h3>
          <p className={`m-0 text-base font-light leading-7 ${bodyTone}`}>
            {tAudit(how.methodologyIntro, locale)}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-[30px] md:grid-cols-2 lg:grid-cols-6">
          {how.pillars.map((pillar, index) => {
            const wide = index >= 3
            return (
              <article
                key={pillar.title.en}
                className={`flex h-full w-full flex-col items-center gap-2 rounded-[10px] px-4 pt-[30px] pb-[50px] transition-shadow duration-300 ease-out ${howSurfaceClass(isLight)} ${
                  wide ? 'lg:col-span-3' : 'lg:col-span-2'
                }`}
              >
                <div className="relative flex min-h-[70px] w-full flex-col items-center justify-center py-1 text-center">
                  <p
                    dir="ltr"
                    className={`m-0 font-bold uppercase leading-tight ${
                      isLight ? 'text-coal-900' : 'text-gold-500'
                    }`}
                  >
                    <span className="text-[2.5rem] leading-tight">{pillar.weight}</span>
                  </p>
                  <p
                    className={`m-0 text-[11px] font-bold uppercase tracking-[0.14em] ${
                      isLight ? 'text-coal-900/50' : 'text-gold-500/70'
                    }`}
                  >
                    {tAudit(how.weightNote, locale)}
                  </p>
                </div>
                <div
                  className={`flex min-h-[30px] w-full items-center justify-center rounded-[2px] px-2 py-1.5 ${howNameBarClass(isLight)}`}
                >
                  <span className="text-center font-bold text-sm uppercase leading-snug break-words hyphens-auto">
                    {tAudit(pillar.title, locale)}
                  </span>
                </div>
                <p className={`m-0 w-full pt-2 text-center text-base font-light leading-7 ${bodyTone}`}>
                  {tAudit(pillar.body, locale)}
                </p>
              </article>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex max-w-3xl flex-col gap-3">
          <h3 className={`m-0 font-sans text-xl font-normal leading-[1.5] tracking-[0.04em] md:text-2xl ${headingTone}`}>
            {tAudit(how.categoriesTitle, locale)}
          </h3>
          <p className={`m-0 text-base font-light leading-7 ${bodyTone}`}>
            {tAudit(how.categoriesIntro, locale)}
          </p>
        </div>
        <ul
          className={`m-0 flex list-none flex-col p-0 ${howSurfaceClass(isLight)} overflow-hidden rounded-[10px]`}
        >
          {how.categories.map((item, index) => (
            <li
              key={item.title.en}
              className={`relative flex flex-col gap-1.5 px-5 py-5 ps-9 ${
                index > 0
                  ? isLight
                    ? 'border-t border-coal-900/10'
                    : 'border-t border-gold-500/25'
                  : ''
              }`}
            >
              <span
                className="absolute start-5 top-[1.55rem] size-1 shrink-0 rounded-[1px] bg-erythro-500"
                aria-hidden
              />
              <h4 className={`m-0 font-sans text-sm font-bold uppercase leading-[1.5] tracking-[0.08em] ${headingTone}`}>
                {tAudit(item.title, locale)}
              </h4>
              <p className={`m-0 text-base font-light leading-7 ${bodyTone}`}>{tAudit(item.body, locale)}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-5">
        <h3 className={`m-0 font-sans text-xl font-normal leading-[1.5] tracking-[0.04em] md:text-2xl ${headingTone}`}>
          {tAudit(how.principlesTitle, locale)}
        </h3>
        <div className="grid grid-cols-1 gap-[30px] md:grid-cols-3">
          {how.principles.map((item) => (
            <article
              key={item.title.en}
              className={`flex h-full w-full flex-col items-center gap-3 rounded-[10px] px-4 pt-[30px] pb-[50px] transition-shadow duration-300 ease-out ${howSurfaceClass(isLight)}`}
            >
              <div
                className={`flex min-h-[30px] w-full items-center justify-center rounded-[2px] px-2 py-1.5 ${howNameBarClass(isLight)}`}
              >
                <span className="text-center font-bold text-sm uppercase leading-snug break-words hyphens-auto">
                  {tAudit(item.title, locale)}
                </span>
              </div>
              <p className={`m-0 w-full text-center text-base font-light leading-7 ${bodyTone}`}>
                {tAudit(item.body, locale)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Strip leading currency marks so we always render ₪ via currencySymbol (like Solutions). */
function splitAuditPrice(price: string) {
  const stripped = price.trim().replace(/^[₪$€]\s*/u, '')
  const match = stripped.match(/^([\d][\d.,]*)(.*)$/u)
  if (!match) return { amount: stripped, suffix: '' }
  return { amount: match[1], suffix: match[2].trim() }
}

const SOLUTION_CTA_LINK_CLASS =
  'inline-flex h-[48px] min-h-[48px] min-w-[183px] shrink-0 cursor-pointer select-none items-center justify-center gap-[10px] rounded-[var(--xl,40px)] border bg-transparent px-[40px] text-[12px] font-normal uppercase leading-[18px] tracking-[2.4px] transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] focus:outline-none focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-erythro-500 active:scale-[0.97] active:brightness-[0.96] active:transition-[transform,filter,background-color,border-color,color,box-shadow] active:duration-100 rtl:text-[14px]'

function AuditPricingCard({
  plan,
  locale,
  isLight,
  onRequestAudit,
}: {
  plan: AuditPageContent['pricing']['plans'][number]
  locale: string
  isLight: boolean
  onRequestAudit: () => void
}) {
  const { open: openContact } = useContactModal()
  const featured = Boolean(plan.featured) || plan.id === 'diagnostic'
  const priceText = tAudit(plan.price, locale)
  const { amount, suffix } = splitAuditPrice(priceText)
  const compareText =
    'priceCompare' in plan && plan.priceCompare ? tAudit(plan.priceCompare, locale) : ''
  const compareAmount = compareText ? splitAuditPrice(compareText).amount : ''
  const priceNote =
    'priceNote' in plan && plan.priceNote ? tAudit(plan.priceNote, locale).trim() : ''
  const shekel = currencySymbol('ILS')
  const ctaHref = freeAuditCtaHref(
    plan.id,
    'ctaHref' in plan ? normalizeCtaHref(plan.ctaHref) : '',
    locale,
  )
  const opensContactModal = isContactModalHref(ctaHref)
  const sampleSlug = auditPricingSampleSlug({
    id: plan.id,
    ctaHref,
    slug: 'slug' in plan && typeof plan.slug === 'string' ? plan.slug : undefined,
  })

  const handleContactCta = () => {
    if (plan.id === 'manual') {
      try {
        sessionStorage.setItem(
          'erythro_order_draft',
          MANUAL_AUDIT_CONTACT_DRAFT[locale] || MANUAL_AUDIT_CONTACT_DRAFT.en,
        )
      } catch {
        /* ignore */
      }
    }
    // Ordinary contact intake (not Free audit pipeline): engineer scopes, then paid audit offline.
    navigateCtaHref(ctaHref || '#contact-modal', { openContact })
  }

  const solutionButtonClassName = featured
    ? 'border-white text-white hover:bg-white hover:text-coal-900 hover:border-white active:bg-white active:text-coal-900 active:border-white aria-busy:bg-white aria-busy:text-coal-900 aria-busy:border-white'
    : isLight
      ? 'border-coal-900 text-coal-900 hover:!bg-erythro-500 hover:!text-white hover:!border-erythro-500 active:!bg-erythro-500 active:!text-white active:!border-erythro-500 aria-busy:!bg-erythro-500 aria-busy:!text-white aria-busy:!border-erythro-500'
      : 'border-[var(--Button-Tertiary-link,#FFE9C7)] text-[var(--Button-Tertiary-link,#FFE9C7)] hover:bg-[var(--Button-Tertiary-link,#FFE9C7)] hover:text-coal-900 hover:border-[var(--Button-Tertiary-link,#FFE9C7)] active:bg-[var(--Button-Tertiary-link,#FFE9C7)] active:text-coal-900 active:border-[var(--Button-Tertiary-link,#FFE9C7)] aria-busy:bg-[var(--Button-Tertiary-link,#FFE9C7)] aria-busy:text-coal-900 aria-busy:border-[var(--Button-Tertiary-link,#FFE9C7)]'

  const priceTone = featured ? 'text-white' : isLight ? 'text-coal-900' : 'text-gold-500'
  const dotClass = featured ? 'bg-white' : 'bg-erythro-500'
  const featureTextClass = featured ? 'text-white' : isLight ? 'text-coal-900' : 'text-white'

  return (
    <article
      className={`relative flex h-full w-full flex-col items-center gap-2 rounded-[10px] px-4 py-[30px] transition-shadow duration-300 ease-out ${
        featured
          ? 'max-lg:mb-4 min-h-[580px] bg-erythro-600 shadow-[0_5px_50px_0_rgba(13,13,13,0.3)] hover:shadow-[0_10px_44px_0_rgba(13,13,13,0.38)] lg:min-h-[560px] xl:min-h-[620px] xl:scale-[1.04] xl:z-[1]'
          : isLight
            ? 'min-h-[520px] border border-[#e0e0e0] bg-white shadow-card-services hover:border-[#1e1e1e] hover:shadow-[0_8px_26px_0_rgba(13,13,13,0.16)] lg:min-h-[500px] xl:min-h-[520px]'
            : 'min-h-[520px] border border-gold-500 bg-[#1E1E1E] hover:shadow-[0_8px_26px_0_rgba(0,0,0,0.45)] lg:min-h-[500px] xl:min-h-[520px]'
      }`}
    >
        {compareAmount ? (
          <p
            dir="ltr"
            className={`absolute top-[17px] font-bold text-sm uppercase text-white ${
              locale === 'he' ? 'start-4' : 'end-4'
            }`}
          >
            <span>{shekel}</span> <span className="line-through">{compareAmount}</span>
          </p>
        ) : null}

        <div className="relative flex min-h-[70px] w-full flex-col items-center justify-center gap-1 py-2 text-center">
          <p dir="ltr" className={`font-bold uppercase leading-tight ${priceTone}`}>
            <span className="text-[1.6125rem] leading-tight">{shekel}</span>{' '}
            <span className="text-[2.5rem] leading-tight">{amount}</span>
            {suffix ? <span className="text-base leading-tight">{suffix}</span> : null}
            {priceNote ? (
              <span className="relative -top-5 inline-block text-sm leading-none">*</span>
            ) : null}
          </p>
          {priceNote ? (
            <p
              className={`m-0 max-w-[90%] text-center text-[11px] font-light leading-4 ${
                featured ? 'text-white/85' : isLight ? 'text-coal-900/70' : 'text-white/70'
              }`}
            >
              * {priceNote}
            </p>
          ) : null}
        </div>

        <div
          className={`flex min-h-[30px] w-full items-center justify-center rounded-[2px] px-2 py-1.5 ${
            featured ? 'bg-white' : isLight ? 'bg-coal-900' : 'bg-gold-500'
          }`}
        >
          <span
            className={`text-center font-bold text-base uppercase leading-snug break-words hyphens-auto ${
              featured ? 'text-erythro-500' : isLight ? 'text-white' : 'text-coal-900'
            }`}
          >
            {tAudit(plan.name, locale)}
          </span>
        </div>

        <ul className="flex w-full flex-1 flex-col gap-4 py-4 ps-4">
          {plan.features.map((feature) => (
            <li key={feature.en} className="relative flex items-start gap-2.5">
              <span
                className={`absolute -start-4 top-2.5 size-1 shrink-0 rounded-[1px] ${dotClass}`}
                aria-hidden
              />
              <p className={`break-words text-base leading-6 lg:text-sm ${featureTextClass}`}>
                {tAudit(feature, locale)}
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-auto flex w-full flex-col items-center gap-3">
          {sampleSlug ? (
            <p className="m-0 text-center">
              <AuditSampleReportLink
                planSlug={sampleSlug}
                locale={locale}
                // Featured card is always dark red — use gold link, not light-theme erythro.
                isLight={featured ? false : isLight}
                compact
              />
            </p>
          ) : null}
          {opensContactModal ? (
            <Button
              variant="solution-cta"
              className={solutionButtonClassName}
              onClick={handleContactCta}
            >
              {tAudit(plan.cta, locale)}
            </Button>
          ) : ctaHref ? (
            <LocaleLink
              href={ctaHref}
              className={`${SOLUTION_CTA_LINK_CLASS} w-full text-center ${solutionButtonClassName}`}
            >
              {tAudit(plan.cta, locale)}
            </LocaleLink>
          ) : (
            <Button
              variant="solution-cta"
              className={solutionButtonClassName}
              onClick={onRequestAudit}
            >
              {tAudit(plan.cta, locale)}
            </Button>
          )}
        </div>
      </article>
  )
}

function AuditPricingPanel({
  locale,
  bodyTone,
  headingTone,
  accentTone,
  isLight,
  onRequestAudit,
}: {
  locale: string
  bodyTone: string
  headingTone: string
  accentTone: string
  isLight: boolean
  onRequestAudit: () => void
}) {
  const auditPage = useAuditPage()
  const { pricing } = auditPage

  return (
    <div
      role="tabpanel"
      id="audit-panel-pricing"
      aria-labelledby="audit-tab-pricing"
      className="flex flex-col gap-8 md:gap-10"
    >
      <div className="flex w-full flex-col gap-3">
        <p className={`m-0 text-[11px] font-bold uppercase tracking-[0.18em] ${accentTone}`}>
          {tAudit(pricing.kicker, locale)}
        </p>
        <h2 className={`m-0 font-sans text-2xl font-normal leading-tight tracking-[0.04em] md:text-3xl ${headingTone}`}>
          {tAudit(pricing.title, locale)}
        </h2>
        <p className={`m-0 max-w-none font-sans text-base font-light leading-7 ${bodyTone}`}>
          {tAudit(pricing.intro, locale)}
        </p>
      </div>

      <div
        className={`grid w-full grid-cols-1 gap-[30px] sm:grid-cols-2 xl:items-stretch ${
          pricing.plans.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
        }`}
      >
        {pricing.plans.map((plan) => (
            <div
              key={plan.id}
              className={`min-w-0 w-full ${
                plan.id === 'diagnostic' || plan.featured ? 'xl:flex xl:items-center' : ''
              }`}
            >
              <AuditPricingCard
                plan={plan}
                locale={locale}
                isLight={isLight}
                onRequestAudit={onRequestAudit}
              />
            </div>
          ))}
      </div>

      <p className={`m-0 text-center text-xs font-light tracking-[0.06em] ${bodyTone}`}>
        {tAudit(pricing.footnote, locale)}
      </p>

      <div className="flex flex-col items-center gap-2 text-center">
        <p className={`m-0 text-sm font-light ${bodyTone}`}>{tAudit(pricing.agency, locale)}</p>
        <LocaleLink
          href="/contacts"
          className={`text-sm font-medium uppercase tracking-[0.12em] transition-colors ${
            isLight ? 'text-coal-900 hover:text-erythro-500' : 'text-gold-500 hover:text-white'
          }`}
        >
          {tAudit(pricing.agencyCta, locale)}
        </LocaleLink>
      </div>
    </div>
  )
}
