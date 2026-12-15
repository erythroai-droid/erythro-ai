'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from '@/components/LocaleLink'
import { BorderBeam } from 'border-beam'
import { useSiteContent } from './SiteContentProvider'
import StylizedSectionTitle from './StylizedSectionTitle'
import Button from './Button'
import { useContactModal } from './ContactModal'
import { loadGsapAfterLcp } from '@/lib/gsapAfterLcp'
import { tAudit } from '@/lib/auditPage'
import { staticAuditPricingPlans } from '@/lib/auditPricingPlans'
import { currencySymbol } from '@/lib/orderPlans'
import { isContactModalHref, navigateCtaHref, normalizeCtaHref } from '@/lib/ctaNav'
import { homeAiAudit as homeAiAuditFallback } from '@/translations'
import { freeAuditCtaHref, freeAuditLpUrl } from '@/lib/auditLp'

interface AiAuditHomeSectionProps {
  locale: string
  theme?: 'light' | 'dark'
}

type ProofSlide = (typeof homeAiAuditFallback.proofSlides)[number]

const AUDIT_BEAM_STYLE = {
  '--pulse-glow-boost': 1.45,
  '--beam-glow-brightness': 1.15,
} as React.CSSProperties

function BodyWithAccent({
  body,
  accent,
  accentClassName,
}: {
  body: string
  accent: string
  accentClassName: string
}) {
  const i = body.indexOf(accent)
  if (i < 0) return <>{body}</>
  return (
    <>
      {body.slice(0, i)}
      <strong className={`font-normal ${accentClassName}`}>{accent}</strong>
      {body.slice(i + accent.length)}
    </>
  )
}

function useCountUp(target: number, active: boolean, durationMs = 1100) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!active) {
      setValue(0)
      return
    }
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion || target <= 0) {
      setValue(target)
      return
    }

    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, target, durationMs])

  return value
}

function LabProtocolCarousel({
  locale,
  label,
  slides,
  light = false,
}: {
  locale: string
  label: string
  slides: ProofSlide[]
  light?: boolean
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const t = (field?: Record<string, string> | null) =>
    (field && (field[locale] || field.en)) || ''

  const safeSlides = slides.length ? slides : homeAiAuditFallback.proofSlides

  useEffect(() => {
    if (paused || safeSlides.length < 2) return
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % safeSlides.length)
    }, 4200)
    return () => window.clearInterval(id)
  }, [paused, safeSlides.length])

  const plate = (
        <div
          className={
            light
              ? 'relative flex h-[380px] w-full flex-col overflow-hidden rounded-[10px] border border-[#d6d6d6] border-t-[3px] border-t-[#e52421] bg-white px-7 py-8 shadow-[0_24px_48px_-36px_rgba(0,0,0,0.22)] sm:h-[400px] sm:px-8 sm:py-9'
              : 'relative flex h-[380px] w-full flex-col rounded-[20px] border border-white/10 bg-coal-500 px-7 py-8 shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:h-[400px] sm:px-8 sm:py-9'
          }
        >
          <p className="m-0 shrink-0 text-[11px] font-medium uppercase tracking-[3.2px] text-erythro-500">
            {label}
          </p>

          <div className="relative min-h-0 flex-1">
            {safeSlides.map((item, i) => {
              const active = i === index
              return (
                <div
                  key={i}
                  aria-hidden={!active}
                  className={`absolute inset-0 flex flex-col items-center justify-center gap-4 px-1 text-center transition-opacity duration-300 ease-out ${
                    active ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                >
                  <p
                    dir="ltr"
                    className={`relative m-0 flex h-[88px] w-full items-start justify-center font-bold leading-none tracking-[-2px] ${light ? 'text-[#1e1e1e]' : 'text-gold-500'}`}
                  >
                    <span className="relative inline-block text-[72px] tabular-nums md:text-[88px]">
                      {active ? <CountUpDigit target={item.value} /> : item.value}
                      {t(item.suffix) ? (
                        <span className={`absolute bottom-[0.55em] start-full ms-0.5 text-[28px] font-bold leading-none md:text-[34px] ${light ? 'text-[#1e1e1e]' : 'text-gold-500'}`}>
                          {t(item.suffix)}
                        </span>
                      ) : null}
                    </span>
                  </p>

                  <p className={`m-0 min-h-[2.5rem] max-w-[16rem] text-[15px] font-light leading-snug ${light ? 'text-[#554f42]' : 'text-[#989898]'}`}>
                    {t(item.support)}
                  </p>
                  <p className={`m-0 min-h-[2.75rem] max-w-[18rem] text-[18px] font-medium leading-snug md:text-[20px] ${light ? 'text-[#1e1e1e]' : 'text-white'}`}>
                    {t(item.impact)}
                  </p>
                  <p className={`m-0 flex min-h-[1.5rem] items-center justify-center gap-2 text-[15px] font-medium ${light ? 'text-[#1e1e1e]' : 'text-white'}`}>
                    <span className="inline-block size-2 shrink-0 rounded-full bg-erythro-500" aria-hidden />
                    {t(item.ask)}
                  </p>
                </div>
              )
            })}
          </div>

          <div
            className="flex shrink-0 items-center justify-center gap-2 pt-1"
            role="tablist"
            aria-label={label}
          >
            {safeSlides.map((_, i) => {
              const selected = i === index
              return (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`${i + 1} / ${safeSlides.length}`}
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    selected
                      ? 'w-6 bg-erythro-500'
                      : light
                        ? 'w-1.5 bg-[#e0e0e0] hover:bg-[#d6d6d6]'
                        : 'w-1.5 bg-white/25 hover:bg-white/45'
                  }`}
                />
              )
            })}
          </div>
        </div>
  )

  return (
    <div
      className={`${light ? '' : 'audit-beam-hue '}overflow-visible p-4 -m-4`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
      }}
    >
      {light ? (
        <div className="w-full">{plate}</div>
      ) : (
        <BorderBeam
          size="pulse-outside"
          colorVariant="colorful"
          strength={0.7}
          duration={2.2}
          theme="dark"
          className="w-full overflow-visible"
          style={AUDIT_BEAM_STYLE}
        >
          {plate}
        </BorderBeam>
      )}
    </div>
  )
}

function CountUpDigit({ target }: { target: number }) {
  const value = useCountUp(target, true, 1100)
  return <>{value}</>
}

export default function AiAuditHomeSection({ locale, theme = 'dark' }: AiAuditHomeSectionProps) {
  const siteContent = useSiteContent()
  const fromCms = siteContent.homeAiAudit
  const disabledAuditPlanIds = siteContent.disabledAuditPlanIds ?? []
  const translations = {
    ...homeAiAuditFallback,
    ...fromCms,
    proofSlides:
      fromCms?.proofSlides?.length ? fromCms.proofSlides : homeAiAuditFallback.proofSlides,
  }
  const { open: openContact } = useContactModal()
  const t = (field?: Record<string, string> | null) =>
    (field && (field[locale] || field.en)) || ''
  const isLight = theme === 'light'

  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const headingRef = useRef<HTMLDivElement | null>(null)
  const bodyRowRef = useRef<HTMLDivElement | null>(null)
  const pricingRef = useRef<HTMLDivElement | null>(null)

  const plans = staticAuditPricingPlans().filter((p) => !disabledAuditPlanIds.includes(p.id))
  const shekel = currencySymbol('ILS')
  const slides = translations.proofSlides

  useEffect(() => {
    let cancelled = false
    let ctx: { revert: () => void } | null = null

    void loadGsapAfterLcp().then(({ gsap, ScrollTrigger }) => {
      if (cancelled || !wrapperRef.current) return

      ctx = gsap.context(() => {
        const mm = gsap.matchMedia()

        // Desktop: slides over the pinned Cases block (Cases → AI Visibility → Services),
        // then pins so Services can slide over it the same way.
        mm.add('(min-width: 1024px)', () => {
          gsap.set(wrapperRef.current, { clipPath: 'none' })
          gsap.set([headingRef.current, bodyRowRef.current, pricingRef.current], {
            opacity: 0,
            y: 40,
          })

          gsap.to([headingRef.current, bodyRowRef.current, pricingRef.current], {
            opacity: 1,
            y: 0,
            duration: 0.55,
            stagger: 0.2,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: wrapperRef.current,
              start: 'top 70%',
              toggleActions: 'play none none reverse',
            },
          })

          ScrollTrigger.create({
            id: 'ai-audit-pin',
            trigger: wrapperRef.current,
            start: 'top top',
            // Cover the Services 160vh lead-in + overlay (same as Cases → AI Visibility).
            end: '+=260%',
            pin: true,
            pinSpacing: false,
            invalidateOnRefresh: true,
          })

          ScrollTrigger.sort()
        })

        mm.add('(max-width: 1023px)', () => {
          gsap.set(wrapperRef.current, { clipPath: 'inset(0% 0% 0% 0%)' })
          gsap.set([headingRef.current, bodyRowRef.current, pricingRef.current], {
            opacity: 0,
            y: 30,
          })

          gsap
            .timeline({
              scrollTrigger: {
                trigger: wrapperRef.current,
                start: 'top 88%',
                toggleActions: 'play none none reverse',
              },
            })
            .to(headingRef.current, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' })
            .to(bodyRowRef.current, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' }, '-=0.35')
            .to(pricingRef.current, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, '-=0.35')
        })
      }, wrapperRef)
    })

    return () => {
      cancelled = true
      ctx?.revert()
    }
  }, [])

  return (
    <>
    {/* Lead-in so Cases stays visible before AI Visibility slides over (Cases pin, pinSpacing: false). */}
    <div className="hidden lg:block h-[160vh] w-full pointer-events-none" aria-hidden />
    <section
      id="ai-audit"
      ref={wrapperRef}
      data-menu-contrast={isLight ? 'light' : 'dark'}
      className={`relative z-[15] flex min-h-[100svh] w-full flex-col overflow-hidden pt-14 pb-28 shadow-[0_-12px_30px_rgba(0,0,0,0.28)] max-lg:rounded-t-[28px] max-lg:pb-36 lg:h-screen lg:justify-center lg:overflow-y-auto lg:py-12 ${
        isLight ? 'bg-[#f3f3f3] text-[#1e1e1e]' : 'dark-gradient-bg'
      }`}
    >
      {isLight ? null : (
        <div className="solution-section-noise absolute inset-0 z-[1] pointer-events-none" aria-hidden />
      )}

      <div className="relative z-10 mx-auto flex w-full max-w-[1170px] flex-1 flex-col justify-center gap-7 px-[30px] lg:gap-8">
        <div
          ref={headingRef}
          className="flex flex-col items-center gap-[5px] text-center"
        >
          <h2 className={`m-0 font-sans text-[32px] font-extralight uppercase leading-tight tracking-[9.6px] lg:text-[48px] lg:leading-[60px] ${isLight ? 'text-[#1e1e1e]' : 'text-white'}`}>
            <StylizedSectionTitle
              text={t(translations.sectionTitle)}
              restClassName={isLight ? 'text-[#1e1e1e]' : 'text-white'}
            />
          </h2>
          <p className={`m-0 font-sans text-base font-light leading-8 tracking-[3.2px] ${isLight ? 'text-[#6b6254]' : 'text-gold-800'}`}>
            {t(translations.sectionSubtitle)}
          </p>
        </div>

        <div
          ref={bodyRowRef}
          className="flex flex-col items-stretch gap-8 lg:flex-row lg:items-center lg:justify-center lg:gap-12 xl:gap-16"
        >
          <div className="flex w-full max-w-[560px] flex-col items-start gap-5 lg:flex-1">
            <div className="flex flex-col gap-1">
              <p className={`m-0 text-[26px] font-extralight leading-tight tracking-[-0.5px] md:text-[36px] lg:text-[40px] ${isLight ? 'text-[#6b6254]' : 'text-[#686868]'}`}>
                {t(translations.headlineMuted)}
              </p>
              <p className={`m-0 pe-1 text-[32px] font-light leading-tight tracking-[-0.5px] md:text-[48px] lg:text-[52px] ${isLight ? 'text-[#1e1e1e]' : 'text-white'}`}>
                {t(translations.headlineEmph)}
              </p>
            </div>

            <p className={`m-0 max-w-[34rem] text-[16px] font-light leading-[1.7] tracking-[0.2px] ${isLight ? 'text-[#554f42]' : 'text-[#b9b9b9]'}`}>
              <BodyWithAccent
                body={t(translations.body)}
                accent={t(translations.bodyAccent)}
                accentClassName={isLight ? 'text-[#1e1e1e]' : 'text-gold-200'}
              />
            </p>

            <div className="flex flex-col items-start gap-3">
              <Button
                variant={isLight ? 'light-accent' : 'dark-outline'}
                showArrow
                type="button"
                onClick={() => window.location.assign(freeAuditLpUrl(locale))}
              >
                {t(translations.ctaLabel)}
              </Button>
              <p className={`m-0 text-[12px] font-light tracking-[1.2px] ${isLight ? 'text-[#6b6254]' : 'text-gold-800'}`}>
                {t(translations.ctaMicro)}
              </p>
            </div>
          </div>

          <aside className="w-full max-w-[400px] shrink-0 lg:w-[400px]">
            <LabProtocolCarousel
              locale={locale}
              label={t(translations.proofLabel)}
              slides={slides}
              light={isLight}
            />
          </aside>
        </div>

        <div ref={pricingRef} className="flex w-full flex-col items-center gap-4">
          <p className="m-0 text-[11px] font-medium uppercase tracking-[3.2px] text-erythro-500">
            {t(translations.pricingKicker)}
          </p>
          <ul className="m-0 flex w-full list-none flex-wrap items-stretch justify-center gap-3 p-0 lg:gap-4">
            {plans.map((plan) => {
              const priceText = tAudit(plan.price, locale)
              const compare = plan.priceCompare ? tAudit(plan.priceCompare, locale) : ''
              const note = plan.priceNote ? tAudit(plan.priceNote, locale) : ''
              const href = freeAuditCtaHref(
                plan.id,
                normalizeCtaHref(plan.ctaHref) || `/order/${plan.slug || plan.id}`,
                locale,
              )
              const featured = Boolean(plan.featured)
              const opensContact = isContactModalHref(href)

              const cardClass = featured
                ? isLight
                  ? 'border-[#1e1e1e] bg-[#1e1e1e] text-white'
                  : 'border-erythro-500/70 bg-erythro-600/90 text-white'
                : isLight
                  ? 'border-[#e0e0e0] bg-white text-[#1e1e1e] hover:border-[#1e1e1e]'
                  : 'border-gold-200/20 bg-white/[0.04] text-white hover:border-gold-200/40'

              const inner = (
                <>
                  <span className={`text-[11px] font-medium uppercase tracking-[0.14em] ${featured ? 'text-[#ffe9c7]' : isLight ? 'text-[#6b6254]' : 'text-gold-200'}`}>
                    {tAudit(plan.name, locale)}
                  </span>
                  <span dir="ltr" className="flex items-baseline gap-1.5 font-light">
                    {compare ? (
                      <span className={`text-[13px] line-through ${isLight && !featured ? 'text-[#6b6254]' : 'text-white/45'}`}>
                        {shekel}
                        {compare}
                      </span>
                    ) : null}
                    <span className={`text-[22px] leading-none ${featured ? 'text-white' : isLight ? 'text-[#1e1e1e]' : 'text-gold-200'}`}>
                      <span className="text-[14px]">{shekel}</span>
                      {priceText}
                    </span>
                  </span>
                  {note ? (
                    <span className={`text-[11px] font-light leading-snug ${isLight && !featured ? 'text-[#554f42]' : 'text-white/55'}`}>{note}</span>
                  ) : null}
                </>
              )

              if (opensContact) {
                return (
                  <li key={plan.id} className="min-w-[140px] flex-1 sm:max-w-[200px] sm:flex-none">
                    <button
                      type="button"
                      onClick={() => navigateCtaHref(href, { openContact })}
                      className={`flex h-full w-full cursor-pointer flex-col items-start gap-1.5 rounded-[14px] border px-4 py-3.5 text-start transition-colors duration-300 ${cardClass}`}
                    >
                      {inner}
                    </button>
                  </li>
                )
              }

              return (
                <li key={plan.id} className="min-w-[140px] flex-1 sm:max-w-[200px] sm:flex-none">
                  <Link
                    href={href}
                    className={`flex h-full w-full flex-col items-start gap-1.5 rounded-[14px] border px-4 py-3.5 transition-colors duration-300 ${cardClass}`}
                  >
                    {inner}
                  </Link>
                </li>
              )
            })}
          </ul>
          <Link
            href="/audit"
            className={`text-[12px] font-light tracking-[1.2px] underline-offset-4 transition-colors hover:underline ${
              isLight ? 'text-[#6b6254] hover:text-[#1e1e1e]' : 'text-gold-800 hover:text-gold-200'
            }`}
          >
            {t(translations.pricingAll)}
          </Link>
        </div>
      </div>
    </section>
    </>
  )
}
