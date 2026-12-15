'use client'

import React, { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
// `/services/{slug}` stays in the URL language on `/ru`, `/he` (Phase 4).
import Link from '@/components/LocaleLink'
import { useSiteContent } from './SiteContentProvider'
import { useContactModal } from './ContactModal'
import { navigateCtaHref } from '@/lib/ctaNav'
import Button from './Button'
import { useCursorGlow } from '@/hooks/useCursorGlow'
import StylizedSectionTitle from './StylizedSectionTitle'
import BidiText from './BidiText'
import { getServiceSlugById } from '@/lib/servicePages'
import { LETS_TALK_SCROLL_EVENT, SKIP_LETS_TALK_SETTLE_EVENT } from '@/lib/letsTalkScroll'
import { loadGsapAfterLcp } from '@/lib/gsapAfterLcp'

interface ServicesSectionProps {
  locale: string
  theme?: 'light' | 'dark'
}

/**
 * Looping card video with a persistent poster underlay (first frame) visible
 * while the file buffers or if playback never starts.
 */
function CardVideo({
  src,
  poster,
  posterAlt,
  label,
  className,
}: {
  src: string
  poster?: string
  posterAlt?: string
  label: string
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [videoReady, setVideoReady] = useState(false)
  const attachedSrcRef = useRef<string | null>(null)

  useEffect(() => {
    setVideoReady(false)
    attachedSrcRef.current = null
    const video = videoRef.current
    if (video) {
      video.removeAttribute('src')
      video.load()
    }
  }, [src])

  useEffect(() => {
    const container = containerRef.current
    const video = videoRef.current
    if (!container || !video) return

    // Cached/fast Blob responses can fire canplay before React attaches JSX
    // handlers — then videoReady stays false and the card stays invisible.
    const markReady = () => setVideoReady(true)
    video.addEventListener('loadeddata', markReady)
    video.addEventListener('canplay', markReady)
    video.addEventListener('playing', markReady)

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (attachedSrcRef.current !== src) {
              attachedSrcRef.current = src
              video.src = src
              video.preload = 'auto'
              video.load()
            }
            if (video.readyState >= 2) markReady()
            void video.play().catch(() => {})
          } else {
            video.pause()
          }
        }
      },
      { rootMargin: '160px 0px', threshold: 0.1 },
    )

    observer.observe(container)

    return () => {
      observer.disconnect()
      video.removeEventListener('loadeddata', markReady)
      video.removeEventListener('canplay', markReady)
      video.removeEventListener('playing', markReady)
    }
  }, [src])

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden ${className ?? ''}`}
    >
      {poster ? (
        <Image
          src={poster}
          alt={posterAlt || label}
          fill
          sizes="(max-width: 1023px) 100vw, 50vw"
          quality={65}
          className="object-cover"
          loading="lazy"
        />
      ) : null}
      <video
        ref={videoRef}
        poster={poster}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          videoReady ? 'opacity-100' : 'opacity-0'
        }`}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onError={() => setVideoReady(false)}
      />
    </div>
  )
}

export default function ServicesSection({ locale, theme = 'dark' }: ServicesSectionProps) {
  const content = useSiteContent()
  const translations = content.services
  const letsTalkTranslations = content.letsTalk
  const navTranslations = content.navbar
  const { open: openContact } = useContactModal()
  // Translate helper
  const t = (field: Record<string, string>) => field[locale] || field['en']

  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const sectionRef = useRef<HTMLDivElement | null>(null)
  const headingRef = useRef<HTMLDivElement | null>(null)
  const cardsRowRef = useRef<HTMLDivElement | null>(null)

  // Desktop LetsTalk Refs
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const bgRef = useRef<HTMLDivElement | null>(null)
  const logoRef = useRef<HTMLDivElement | null>(null)
  const headingContactRef = useRef<HTMLHeadingElement | null>(null)
  const subtextRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLDivElement | null>(null)

  // Mobile LetsTalk Refs
  const mobileContactRef = useRef<HTMLDivElement | null>(null)
  const mobileLogoRef = useRef<HTMLDivElement | null>(null)
  const mobileHeadingRef = useRef<HTMLHeadingElement | null>(null)
  const mobileSubtextRef = useRef<HTMLDivElement | null>(null)
  const mobileButtonRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false
    let ctx: { revert: () => void } | null = null

    void loadGsapAfterLcp().then(({ gsap, ScrollTrigger }) => {
      if (cancelled) return
      ctx = gsap.context(() => {
      const mm = gsap.matchMedia()

      // Desktop animation: Pinning, horizontal side-scrolling cards with scrubbing
      mm.add('(min-width: 1024px)', () => {
        // Services initial state
        gsap.set(headingRef.current, {
          opacity: 0,
          y: 40,
        })
        gsap.set(cardsRowRef.current, {
          opacity: 0,
          y: 40,
        })

        // LetsTalk initial states
        gsap.set(overlayRef.current, {
          clipPath: 'inset(50% 0% 50% 0%)',
        })
        gsap.set(logoRef.current, {
          scale: 1.8,
          y: 170,
          opacity: 0,
          transformOrigin: 'center center',
        })
        gsap.set(headingContactRef.current, {
          scale: 1.3,
          y: 280, // Start slightly below final large pose for the appear rise
          opacity: 0,
          transformOrigin: 'center center',
        })
        gsap.set(subtextRef.current, {
          opacity: 0,
          y: 40,
        })
        gsap.set(buttonRef.current, {
          opacity: 0,
          y: 40,
        })

        // Separate reveal animation (triggers earlier, when section enters viewport)
        gsap.to([headingRef.current, cardsRowRef.current], {
          opacity: 1,
          y: 0,
          duration: 0.8,
          stagger: 0.25,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 80%',
            toggleActions: 'play none none reverse',
            // Re-evaluate after pin/refresh so hash / menu jumps still reveal cards.
            invalidateOnRefresh: true,
          },
        })

        // Gate forward scroll until Lets Talk copy (heading → CTA) has fully settled.
        // Progress-based (not tl.call) so scrub lag can't flicker reverse/restart settle —
        // that restart loop felt like a long post-CTA delay, especially with HE line wraps.
        let settleGateProgress: number | null = null
        let settleComplete = false
        let settleStartTime = 0
        // Hero / nav jump: skip the gate and snap settle once the overlay is open.
        let jumpToLetsTalk = false
        let jumpTargetTop: number | null = null

        const blockForwardWhileSettling = (event: WheelEvent) => {
          if (jumpToLetsTalk || settleGateProgress == null || settleComplete) return
          if (event.deltaY > 0) event.preventDefault()
        }
        window.addEventListener('wheel', blockForwardWhileSettling, { passive: false })

        const settleTl = gsap.timeline({
          paused: true,
          onComplete: () => {
            settleComplete = true
            settleGateProgress = null
          },
          onReverseComplete: () => {
            settleComplete = false
            settleGateProgress = null
          },
        })
        settleTl
          // 1) Heading rises/fades in under the large logo
          .to(
            headingContactRef.current,
            { opacity: 1, y: 260, duration: 0.75, ease: 'power2.out' },
            0,
          )
          // 2) Scale logo + heading to final layout
          .to(
            logoRef.current,
            { scale: 1, y: 0, duration: 0.85, ease: 'power2.inOut' },
            0.45,
          )
          .to(
            headingContactRef.current,
            { scale: 1, y: 0, duration: 0.85, ease: 'power2.inOut' },
            0.45,
          )
          // 3) Remaining copy + CTA, with a short cascade
          .to(
            subtextRef.current,
            { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' },
            1.05,
          )
          .to(
            buttonRef.current,
            { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' },
            1.25,
          )

        const revealLetsTalkFully = () => {
          settleTl.progress(1)
          settleComplete = true
          settleGateProgress = null
          jumpToLetsTalk = false
          jumpTargetTop = null
        }

        let tl: gsap.core.Timeline

        const onScrollToLetsTalk = (event: Event) => {
          const st = tl?.scrollTrigger
          if (!st || !settleStartTime) return
          const total = tl.duration()
          if (total <= 0) return

          const detail = (event as CustomEvent<{ behavior?: ScrollBehavior }>).detail
          const behavior = detail?.behavior ?? 'smooth'
          // Land exactly when Let’s Talk settle begins (overlay open). Going further
          // into the hold is where Solutions already overlaps from below.
          const targetProgress = Math.min(0.999, settleStartTime / total)
          const top = st.start + targetProgress * (st.end - st.start)

          jumpToLetsTalk = true
          jumpTargetTop = top
          settleGateProgress = null

          window.scrollTo({ top, behavior })

          if (behavior === 'auto') {
            st.scroll(top)
            revealLetsTalkFully()
            ScrollTrigger.update()
          }
        }
        window.addEventListener(LETS_TALK_SCROLL_EVENT, onScrollToLetsTalk)
        window.addEventListener(SKIP_LETS_TALK_SETTLE_EVENT, revealLetsTalkFully)

        tl = gsap.timeline({
          scrollTrigger: {
            id: 'services-pin',
            trigger: sectionRef.current,
            start: 'top top',
            // Pin must outlast Solutions lead-in (ride-up). Keep end only slightly
            // past lead-in so CTA→Solutions doesn't feel like a long dead scroll.
            end: '+=800%',
            pin: true,
            pinSpacing: false, // SolutionSection will slide over it
            scrub: 1, // Smooth scrub
            invalidateOnRefresh: true,
            onUpdate(self) {
              const total = tl.duration()
              if (!settleStartTime || total <= 0) return
              const settleAtProgress = Math.min(0.999, settleStartTime / total)

              if (jumpToLetsTalk) {
                const nearTarget =
                  jumpTargetTop != null && Math.abs(self.scroll() - jumpTargetTop) < 140
                if (self.progress >= settleAtProgress - 0.001 || nearTarget) {
                  if (jumpTargetTop != null) self.scroll(jumpTargetTop)
                  revealLetsTalkFully()
                  ScrollTrigger.update()
                }
                return
              }

              if (self.progress >= settleAtProgress - 0.0005) {
                if (!settleComplete && settleTl.progress() < 1) {
                  if (settleGateProgress == null) {
                    settleGateProgress = settleAtProgress
                  }
                  if (!settleTl.isActive()) {
                    settleTl.play()
                  }
                }
                if (!settleComplete && self.progress > settleAtProgress) {
                  self.scroll(self.start + settleAtProgress * (self.end - self.start))
                }
              } else if (self.progress < settleAtProgress - 0.02) {
                if (settleTl.progress() > 0 || settleComplete || settleGateProgress != null) {
                  settleTl.pause(0)
                  settleComplete = false
                  settleGateProgress = null
                }
              }
            },
          },
        })
        ScrollTrigger.sort()

        // Hold on the first card (Design & Branding) — felt when scrolling back up to Cases
        tl.to({}, { duration: 1.4 })

        // Horizontal scroll (stops when the last card is fully visible)
        const maxScroll = () => {
          if (!cardsRowRef.current) return 0
          return cardsRowRef.current.scrollWidth - window.innerWidth
        }
        tl.to(cardsRowRef.current, {
          // LTR track: EN/RU move left (−x). HE is right-aligned with reversed
          // card order, so scrub uses +x to advance 01→02→03 in RTL reading order.
          x: () => (locale === 'he' ? 1 : -1) * maxScroll(),
          ease: 'none',
          duration: 2.0,
        })

        // Hold on the last service card before Let’s Talk opens
        tl.to({}, { duration: 1.2 })

        // 3. LetsTalk Background opens from middle up and down
        tl.fromTo(
          overlayRef.current,
          {
            clipPath: 'inset(50% 0% 50% 0%)',
          },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            duration: 1.0,
            ease: 'power2.inOut',
          },
          '+=0.4',
        )

        // Fade in the logo quickly at the start of block reveal
        tl.to(
          logoRef.current,
          {
            opacity: 1,
            duration: 0.3,
            ease: 'power1.out',
          },
          '-=0.9',
        )

        // Scrub progress where time-based settle should start (after logo fade).
        settleStartTime = tl.duration()

        // Brief post-CTA hold — gate already ensures the button is visible before
        // scroll continues; a long hold here feels like dead delay at block end.
        tl.to({}, { duration: 0.5 })

        return () => {
          window.removeEventListener('wheel', blockForwardWhileSettling)
          window.removeEventListener(LETS_TALK_SCROLL_EVENT, onScrollToLetsTalk)
          window.removeEventListener(SKIP_LETS_TALK_SETTLE_EVENT, revealLetsTalkFully)
        }
      })

      // Mobile/tablet animation: Simple scroll trigger (no pinning/snapping)
      mm.add('(max-width: 1023px)', () => {
        // Services mobile entrance
        gsap.set(headingRef.current, {
          opacity: 0,
          y: 30,
        })
        const cards = cardsRowRef.current ? cardsRowRef.current.children : []
        gsap.set(cards, {
          opacity: 0,
          y: 30,
        })

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 92%',
            toggleActions: 'play none none reverse',
          },
        })

        tl.to(headingRef.current, {
          opacity: 1,
          y: 0,
          duration: 0.6,
          ease: 'power2.out',
        })

        if (cards.length > 0) {
          tl.to(
            cards,
            {
              opacity: 1,
              y: 0,
              duration: 0.6,
              stagger: 0.2,
              ease: 'power2.out',
            },
            '-=0.3',
          )
        }

        // LetsTalk mobile entrance
        gsap.set([mobileLogoRef.current, mobileHeadingRef.current, mobileSubtextRef.current, mobileButtonRef.current], {
          opacity: 0,
          y: 30,
        })

        const contactTl = gsap.timeline({
          scrollTrigger: {
            trigger: mobileContactRef.current,
            start: 'top 92%',
            toggleActions: 'play none none reverse',
          },
        })

        contactTl
          .to(mobileLogoRef.current, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' })
          .to(mobileHeadingRef.current, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.4')
          .to(mobileSubtextRef.current, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.4')
          .to(mobileButtonRef.current, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.4')
      })
    }, wrapperRef)

      // After locale/dir changes, refresh so pin start + reveal match the new layout.
      requestAnimationFrame(() => {
        ScrollTrigger.refresh()
      })
    })

    return () => {
      cancelled = true
      ctx?.revert()
    }
  }, [locale])

  const isLight = theme === 'light'

  useCursorGlow(sectionRef)

  return (
    <div ref={wrapperRef} className="relative w-full lg:z-20 lg:pointer-events-none">
      {/* Lead-in so Cases stays visible before Services slides over / when scrolling back up. */}
      <div className="hidden lg:block h-[160vh] w-full pointer-events-none" />

      <section
        id="services"
        ref={sectionRef}
        data-glow-x={isLight ? '50' : '28'}
        data-glow-y={isLight ? '36' : '72'}
        className="pt-20 pb-20 lg:py-0 lg:pt-20 lg:h-screen lg:flex lg:flex-col lg:justify-start w-full transition-colors duration-500 border-t border-b border-coal-400/5 dark:border-white/5 relative z-10 max-lg:rounded-t-[28px] lg:overflow-visible select-none pointer-events-auto"
      >
        <div
          className={`absolute inset-0 overflow-hidden pointer-events-none max-lg:rounded-t-[28px] ${
            isLight ? 'premium-light-bg' : 'premium-dark-bg'
          }`}
          aria-hidden
        />
        {isLight ? null : (
          <div
            className="solution-section-noise absolute inset-0 z-[1] pointer-events-none max-lg:rounded-t-[28px]"
            aria-hidden
          />
        )}

        <div className="w-full flex flex-col justify-center pt-0 pb-6 lg:pt-0 lg:pb-12 relative z-10">
          {/* Headings */}
          <div
            ref={headingRef}
            className="text-center max-w-3xl mx-auto flex flex-col items-center gap-3 px-[30px] mb-8 lg:mb-12"
          >
            <h2 className="font-sans text-[32px] lg:text-[48px] font-extralight leading-tight lg:leading-[60px] tracking-[9.6px] uppercase">
              <StylizedSectionTitle
                text={t(translations.sectionTitle)}
                restClassName={theme === 'light' ? 'text-coal-900' : 'text-white'}
              />
            </h2>
            <p
              className={`font-sans text-sm lg:text-base font-light leading-relaxed lg:leading-[32px] tracking-[3.2px] text-center ${
                isLight ? 'text-gold-900' : 'text-gold-800'
              }`}
            >
              {t(translations.sectionSubtitle)}
            </p>
          </div>

          {/* Service Cards Horizontal Scroll Track.
              Force LTR on the track so w-max layout is predictable. Hebrew keeps
              RTL reading order on desktop by reversing items + right-aligning + +x scrub.
              On mobile, flex-col-reverse restores 01→04 top-to-bottom while the reversed
              array still feeds the desktop horizontal scrub. */}
          <div className="w-full overflow-hidden lg:overflow-x-clip lg:overflow-y-visible py-6 lg:py-8">
            <div
              ref={cardsRowRef}
              dir="ltr"
              className={`flex gap-6 lg:gap-10 w-full lg:w-max px-[30px] lg:px-0 ${
                locale === 'he'
                  ? 'flex-col-reverse lg:flex-row lg:ms-auto lg:me-0'
                  : 'flex-col lg:flex-row lg:ms-0 lg:me-auto'
              }`}
              style={{
                paddingLeft: 'max(30px, calc((100% - 1170px) / 2 + 30px))',
                paddingRight: 'max(30px, calc((100% - 1170px) / 2 + 30px))',
              }}
            >
              {(locale === 'he' ? [...translations.items].reverse() : translations.items).map(
                (item) => {
                const itemTitle = t(item.title)
                const itemFeatures = item.features[locale] || item.features['en']
                const isRtl = locale === 'he'

                return (
                  <div
                    key={item.id}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className="shrink-0 w-full lg:w-[1170px] px-1 py-2 lg:px-2 lg:py-3"
                  >
                    <div
                      className={`relative w-full lg:h-[480px] rounded-[20px] border shadow-card-services-dark overflow-hidden group transition-all duration-500 flex flex-col lg:flex-row gap-6 lg:gap-0 items-stretch ${
                        theme === 'dark'
                          ? 'border-white/5 hover:border-erythro-500/30 hover:shadow-[0_8px_32px_0_rgba(0,0,0,0.45)]'
                          : 'landing-grad-dark border-white/10 text-white hover:border-white/25 hover:shadow-[0_8px_32px_0_rgba(0,0,0,0.45)]'
                      }`}
                      style={theme === 'dark' ? { background: 'var(--service-card-bg)' } : undefined}
                    >
                    {/* Background noise & hover spot */}
                    <div className={`absolute inset-0 bg-noise pointer-events-none ${isLight ? 'opacity-15' : 'opacity-30'}`} />
                    <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent transition-all duration-500 pointer-events-none group-hover:to-erythro-500/5" />

                    {/* Card Image */}
                    <div
                      className={`w-full lg:w-1/2 overflow-hidden relative shrink-0 aspect-[16/10] lg:aspect-auto lg:h-full border-white/5 border-b lg:border-b-0 ${
                        isRtl
                          ? 'lg:border-l lg:rounded-r-[20px] lg:rounded-l-none'
                          : 'lg:border-r lg:rounded-l-[20px] lg:rounded-r-none'
                      } rounded-t-[20px] rounded-b-none`}
                    >
                      {item.video ? (
                        <CardVideo
                          src={item.video}
                          poster={item.videoPoster || item.image || undefined}
                          posterAlt={item.videoPosterAlt || itemTitle}
                          label={itemTitle}
                          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                        />
                      ) : (
                        <img
                          src={item.image}
                          alt={item.videoPosterAlt || itemTitle}
                          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                          loading="lazy"
                        />
                      )}
                    </div>


                    {/* Card Content */}
                    <div className="w-full lg:w-1/2 flex flex-col justify-between h-full gap-6 text-start p-6 pt-0 lg:p-12 relative">
                      {/* Background Letter "e" — centered, full width of content block */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden">
                        <svg
                          viewBox="0 0 598 614"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          className="w-full h-auto"
                          aria-hidden="true"
                        >
                          <path
                            d="M307.133 464.906C244.462 451.569 197.579 419.178 187.533 353.919H591.781C595.608 332.008 598 302.475 598 277.229C598 92.886 490.36 0 308.568 0C308.09 0 307.133 0 306.654 0V123.372C308.568 123.372 310.482 123.372 312.395 123.372C386.069 123.372 423.862 161.002 426.254 235.787H306.654H187.054H6.6976C2.392 259.128 0 284.374 0 311.525C0 507.3 121.514 602.092 307.133 614V465.383V464.906Z"
                            fill={isLight ? 'rgba(255,255,255,0.07)' : 'var(--service-card-e, #f1d9b5)'}
                          />
                        </svg>
                      </div>
                      <div className="flex flex-col gap-6 relative z-10">
                        <h3 className={`font-sans text-xl lg:text-[40px] font-extralight tracking-[2px] lg:tracking-[8px] leading-tight lg:leading-[50px] ${isLight ? 'text-white' : 'text-[var(--service-card-header,#0D0D0D)]'}`}>
                          {itemTitle}
                        </h3>
                        <ul className="flex flex-col gap-3">
                          {itemFeatures.map((feature, fIdx) => (
                            <li
                              key={fIdx}
                              className={`flex items-center gap-3 font-sans text-base lg:text-[14px] font-normal tracking-[1.2px] lg:tracking-[3.2px] leading-normal lg:leading-[24px] ${isLight ? 'text-white/75' : 'text-[var(--service-card-list,#1E1E1E)]'}`}
                            >
                              <span className="w-1 h-1 bg-erythro-500 shrink-0 rotate-45" />
                              <BidiText>{feature}</BidiText>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-4 relative z-10">
                        {(() => {
                          const slug = item.slug || getServiceSlugById(item.id)
                          const moreLabel = isRtl ? 'עוד' : locale === 'ru' ? 'подробнее' : 'more'
                          if (slug) {
                            return (
                              <Link
                                href={`/services/${slug}`}
                                className={`group inline-flex items-center gap-2 font-sans text-sm font-medium uppercase tracking-[0.14em] transition-colors ${
                                  theme === 'dark'
                                    ? 'text-gold-100 hover:text-gold-500'
                                    : 'text-[#ffe9c7] hover:text-white'
                                }`}
                              >
                                {moreLabel}
                                <span aria-hidden className="transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
                                  →
                                </span>
                              </Link>
                            )
                          }
                          return (
                            <Button
                              variant="dark-outline"
                              showArrow
                              onClick={() => openContact()}
                            >
                              {moreLabel}
                            </Button>
                          )
                        })()}
                      </div>
                    </div>

                    {/* Number Tag */}
                    <div
                      className={`absolute bottom-0 ${
                        isRtl ? 'left-0' : 'right-0'
                      } w-14 h-14 bg-erythro-500 flex items-center justify-center font-sans font-bold text-lg text-white select-none`}
                    >
                      {item.number}
                    </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* DESKTOP LETS TALK OVERLAY (Absolute, triggered on horizontal scroll end) */}
        {/* ============================================================== */}
        <div
          ref={overlayRef}
          id="contacts"
          className="absolute inset-0 z-25 hidden lg:flex flex-col items-center justify-center gap-8 md:gap-[30px] bg-transparent pointer-events-none"
          style={{
            clipPath: 'inset(50% 0% 50% 0%)',
          }}
        >
          {/* Background container that opens from the center */}
          <div
            ref={bgRef}
            className="absolute inset-0 z-0 pointer-events-none lets-talk-bg"
          />
          <div
            className="solution-section-noise absolute inset-0 z-[1] pointer-events-none"
            aria-hidden
          />

          {/* Logo */}
          <div
            ref={logoRef}
            className="w-full max-w-[280px] sm:max-w-[420px] lg:max-w-[700px] h-auto flex justify-center px-6 relative z-10"
          >
            <svg
              viewBox="0 0 138 30"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-auto drop-shadow-[0_10px_20px_rgba(0,0,0,0.15)] text-white"
            >
              <g clipPath="url(#clip_let_talk_logo_desktop)">
                <path
                  d="M20.1534 23.5004V6.96576H25.3641V9.89976H25.433C25.7501 8.84407 26.2188 8.06258 26.8804 7.58272C27.5283 7.10286 28.3968 6.86979 29.4582 6.86979C30.5196 6.86979 29.9958 6.86979 30.2439 6.8835C30.4921 6.8835 30.7126 6.91092 30.9332 6.92463V11.3805C30.7264 11.3668 30.4093 11.3393 29.9958 11.3119C29.5823 11.2982 29.1825 11.2845 28.8103 11.2845C28.1624 11.2845 27.5972 11.4353 27.101 11.7232C26.6047 12.0112 26.2188 12.4225 25.9431 12.9572C25.6674 13.4919 25.5295 14.1362 25.5295 14.904V23.5004H20.1534Z"
                  fill="white"
                />
                <path
                  d="M34.1037 29.8757L34.3656 25.79L36.2955 25.8311C36.7366 25.8586 37.0812 25.8311 37.3707 25.7352C37.6464 25.6392 37.8669 25.461 38.0324 25.2142C38.1978 24.9674 38.3218 24.6383 38.4183 24.227L38.6389 23.4867L32.2841 6.96576H37.9083L40.3758 14.6984C40.6928 15.7541 40.9961 16.8098 41.2718 17.8792C41.5475 18.9486 41.8232 20.0317 42.0989 21.1285H40.6653C40.941 20.0317 41.2167 18.9349 41.4924 17.8655C41.7818 16.796 42.0851 15.7404 42.4297 14.6984L44.9661 6.96576H50.5352L43.4085 25.694C43.05 26.6675 42.6089 27.4627 42.0989 28.1071C41.5889 28.7514 40.9685 29.2176 40.2517 29.5329C39.5349 29.8483 38.6665 29.9991 37.6602 29.9991C36.6539 29.9991 36.4471 29.9991 35.8406 29.9717C35.2203 29.9442 34.6413 29.9168 34.1037 29.8757Z"
                  fill="white"
                />
                <path
                  d="M63.1759 6.96576V11.0651H51.8034V6.96576H63.1759ZM54.4915 2.59217H59.8675V18.0574C59.8675 18.5647 59.9778 18.9211 60.1846 19.1131C60.3914 19.3187 60.7911 19.4147 61.3563 19.4147C61.9215 19.4147 61.9215 19.4147 62.3075 19.4147C62.6934 19.4147 62.9691 19.4147 63.1346 19.3873L63.2862 23.4455C62.9278 23.4455 62.4729 23.5141 61.9077 23.5278C61.3425 23.5415 60.7636 23.5552 60.1846 23.5552C58.2409 23.5552 56.8211 23.1713 55.8837 22.4036C54.9601 21.6358 54.4915 20.4567 54.4915 18.8526V2.59217Z"
                  fill="white"
                />
                <path
                  d="M71.2125 14.4242V23.5141H65.8364V0.480784H71.1849V11.3393H70.4405C70.9368 9.91347 71.6536 8.77552 72.6047 7.92548C73.5559 7.07544 74.8103 6.63671 76.368 6.63671C77.9257 6.63671 78.6011 6.89721 79.442 7.40449C80.2967 7.92548 80.9446 8.65213 81.4132 9.62556C81.8681 10.5853 82.1025 11.7369 82.1025 13.0806V23.5004H76.7264V14.1637C76.7264 13.1902 76.4921 12.4499 76.0234 11.9426C75.5547 11.4216 74.893 11.1748 74.0246 11.1748C73.1561 11.1748 72.9631 11.2982 72.5358 11.5313C72.1085 11.7644 71.7914 12.1208 71.5571 12.6007C71.3227 13.0806 71.2125 13.6838 71.2125 14.4105V14.4242Z"
                  fill="white"
                />
                <path
                  d="M85.5211 23.5004V6.96576H90.7318V9.89976H90.7869C91.104 8.84407 91.5727 8.06258 92.2343 7.58272C92.8822 7.10286 93.7507 6.86979 94.8121 6.86979C95.8735 6.86979 95.3497 6.86979 95.5978 6.8835C95.846 6.8835 96.0665 6.91092 96.2871 6.92463V11.3805C96.0803 11.3668 95.7633 11.3393 95.3497 11.3119C94.9362 11.2982 94.5364 11.2845 94.1642 11.2845C93.5163 11.2845 92.9512 11.4353 92.4549 11.7232C91.9586 12.0112 91.5727 12.4225 91.297 12.9572C91.0213 13.4919 90.8834 14.1362 90.8834 14.904V23.5004H85.5073H85.5211Z"
                  fill="white"
                />
                <path
                  d="M106.295 23.8569C104.558 23.8569 103.028 23.5004 101.732 22.7875C100.436 22.0745 99.43 21.0737 98.7132 19.7849C97.9964 18.4961 97.638 16.988 97.638 15.2468C97.638 13.5056 97.9964 12.0112 98.7132 10.7224C99.43 9.43361 100.436 8.43276 101.732 7.70612C103.028 6.97947 104.558 6.623 106.295 6.623C108.032 6.623 109.548 6.97947 110.844 7.70612C112.14 8.43276 113.146 9.43361 113.863 10.7224C114.58 12.0112 114.938 13.5193 114.938 15.2468C114.938 16.9743 114.58 18.4961 113.863 19.7849C113.146 21.0737 112.14 22.0745 110.844 22.7875C109.548 23.5004 108.032 23.8569 106.295 23.8569ZM106.295 19.6615C106.929 19.6615 107.48 19.4833 107.963 19.1405C108.445 18.784 108.818 18.2905 109.093 17.6324C109.369 16.9743 109.493 16.1791 109.493 15.2742C109.493 14.3693 109.355 13.5467 109.093 12.8886C108.818 12.2442 108.445 11.7369 107.963 11.3942C107.48 11.0377 106.929 10.8732 106.295 10.8732C105.661 10.8732 105.082 11.0514 104.599 11.3942C104.117 11.7369 103.731 12.2442 103.469 12.8886C103.207 13.5467 103.069 14.3419 103.069 15.2742C103.069 16.2065 103.207 16.988 103.469 17.6461C103.731 18.3042 104.103 18.7978 104.599 19.1542C105.082 19.5107 105.647 19.6752 106.295 19.6752V19.6615Z"
                  fill="white"
                />
                <path
                  d="M9.16691 19.7986C7.3611 19.4147 6.01019 18.4824 5.72071 16.6041H17.3689C17.4792 15.9734 17.5481 15.1234 17.5481 14.3967C17.5481 9.09086 14.4465 6.41735 9.20827 6.41735C9.19449 6.41735 9.16692 6.41735 9.15313 6.41735V9.96832C9.20827 9.96832 9.26341 9.96832 9.31855 9.96832C11.4414 9.96832 12.5304 11.0514 12.5993 13.2039H9.15313H5.70692H0.510037C0.385974 13.8758 0.31705 14.6024 0.31705 15.3839C0.31705 21.0188 3.8184 23.7472 9.16691 24.0899V19.8123V19.7986Z"
                  fill="white"
                />
                <path
                  d="M136.043 6.623H122.63C121.549 6.623 120.672 7.49464 120.672 8.56987V21.91C120.672 22.9852 121.549 23.8569 122.63 23.8569H136.043C137.124 23.8569 138 22.9852 138 21.91V8.56987C138 7.49464 137.124 6.623 136.043 6.623Z"
                  fill="white"
                />
                <path
                  d="M126.214 19.7301C125.745 19.7301 125.332 19.6615 124.973 19.5107C124.615 19.3599 124.339 19.1268 124.132 18.8252C123.926 18.5235 123.829 18.1397 123.829 17.6735C123.829 17.2074 123.898 16.9606 124.036 16.6864C124.174 16.4122 124.367 16.1928 124.601 16.0146C124.835 15.8363 125.125 15.7129 125.456 15.617C125.787 15.521 126.131 15.4661 126.503 15.4661C126.917 15.4113 127.234 15.3702 127.482 15.329C127.73 15.2879 127.91 15.2194 128.02 15.1371C128.13 15.0548 128.185 14.9589 128.185 14.8218V14.7943C128.185 14.6847 128.158 14.6024 128.089 14.5201C128.02 14.4379 127.937 14.383 127.813 14.3419C127.22 14.2734 127.069 14.3008 126.945 14.3419C126.821 14.383 126.71 14.4653 126.641 14.5613C126.572 14.6572 126.517 14.7669 126.49 14.9177L124.091 14.8629C124.146 14.3693 124.298 13.9306 124.56 13.5741C124.822 13.2177 125.208 12.9435 125.69 12.7515C126.173 12.5596 126.779 12.4636 127.482 12.4636C128.185 12.4636 128.488 12.5184 128.902 12.6281C129.316 12.7378 129.66 12.9023 129.95 13.108C130.239 13.3136 130.446 13.5741 130.598 13.8758C130.749 14.1774 130.818 14.5201 130.818 14.904V19.6204H128.268V18.6332H128.24C128.089 18.9074 127.91 19.1268 127.717 19.2913C127.524 19.4558 127.289 19.5655 127.041 19.6341C126.793 19.7026 126.517 19.7438 126.214 19.7438V19.7301ZM127.082 18.0848C127.275 18.0848 127.455 18.0437 127.634 17.9751C127.813 17.9066 127.951 17.7969 128.075 17.6461C128.199 17.4953 128.24 17.3308 128.24 17.1114V16.5493C128.171 16.5767 128.102 16.6041 128.034 16.6178C127.965 16.6315 127.882 16.6589 127.799 16.6864C127.717 16.7138 127.62 16.7275 127.524 16.7412C127.427 16.7549 127.317 16.7823 127.193 16.8098C127.013 16.8372 126.848 16.892 126.724 16.9469C126.6 17.0017 126.49 17.1799 126.421 17.1799C126.421 17.1799 126.324 17.3856 126.324 17.4953C126.324 17.605 126.352 17.7283 126.421 17.8106C126.49 17.8929 126.572 17.9614 126.696 18.0163C126.821 18.0711 126.945 18.0848 127.096 18.0848H127.082Z"
                  fill="#E52421"
                />
                <path
                  d="M133.451 12.066C133.051 12.066 132.72 11.9426 132.459 11.7095C132.197 11.4765 132.073 11.1748 132.073 10.8184C132.073 10.4619 132.197 10.1603 132.459 9.92719C132.72 9.69411 133.051 9.57072 133.451 9.57072C133.851 9.57072 134.182 9.69411 134.444 9.92719C134.705 10.1603 134.829 10.4619 134.829 10.8184C134.829 11.1748 134.705 11.4765 134.444 11.7095C134.182 11.9426 133.851 12.066 133.451 12.066ZM132.141 19.6067V12.6007H134.774V19.6067H132.141Z"
                  fill="#E52421"
                />
              </g>
              <defs>
                <clipPath id="clip_let_talk_logo_desktop">
                  <rect width="138" height="30" fill="white" />
                </clipPath>
              </defs>
            </svg>
          </div>

          {/* Heading */}
          <h2
            ref={headingContactRef}
            className="font-heading-4xl text-center text-white max-w-[1170px] leading-tight md:leading-[60px] text-[32px] md:text-[48px] select-text px-6 normal-case tracking-normal relative z-10"
          >
            {t(letsTalkTranslations.heading)}
          </h2>

          {/* Subheading */}
          <div
            ref={subtextRef}
            className="text-center text-white max-w-[1170px] select-text px-6 relative z-10"
          >
            <span className="font-light text-[20px] md:text-[30px] leading-[30px] md:leading-[48px] opacity-90">
              {t(letsTalkTranslations.subheadingPrefix)}{' '}
            </span>
            <span className="font-bold text-[28px] md:text-[40px] leading-[36px] md:leading-[80px]">
              n8n
            </span>
          </div>

        {/* Button */}
        <div ref={buttonRef} className="relative z-10 mt-2 pointer-events-auto">
            <Button
              variant="white-outline"
              onClick={() =>
                navigateCtaHref(navTranslations.ctaHref || '#contact-modal', { openContact })
              }
            >
              {t(navTranslations.ctaLabel)}
            </Button>
          </div>
        </div>
      </section>

      {/* ============================================================== */}
      {/* MOBILE LETS TALK FLOW BLOCK (Renders sequentially below services) */}
      {/* ============================================================== */}
      <div
        id="contacts-mobile"
        ref={mobileContactRef}
        className="relative z-20 -mt-8 flex min-h-[100svh] w-full flex-col items-center justify-center gap-8 overflow-hidden rounded-t-[28px] py-[80px] pb-[220px] shadow-[0_-12px_30px_rgba(0,0,0,0.28)] lets-talk-bg pointer-events-auto md:gap-[30px] md:py-[120px] md:pb-[240px] lg:hidden"
      >
        <div
          className="solution-section-noise absolute inset-0 z-[1] pointer-events-none"
          aria-hidden
        />
        <div
          ref={mobileLogoRef}
          className="w-full max-w-[280px] sm:max-w-[420px] h-auto flex justify-center px-6 relative z-10"
        >
          <svg
            viewBox="0 0 138 30"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-auto drop-shadow-[0_10px_20px_rgba(0,0,0,0.15)] text-white"
          >
            <g clipPath="url(#clip_let_talk_logo_mobile)">
              <path
                d="M20.1534 23.5004V6.96576H25.3641V9.89976H25.433C25.7501 8.84407 26.2188 8.06258 26.8804 7.58272C27.5283 7.10286 28.3968 6.86979 29.4582 6.86979C30.5196 6.86979 29.9958 6.86979 30.2439 6.8835C30.4921 6.8835 30.7126 6.91092 30.9332 6.92463V11.3805C30.7264 11.3668 30.4093 11.3393 29.9958 11.3119C29.5823 11.2982 29.1825 11.2845 28.8103 11.2845C28.1624 11.2845 27.5972 11.4353 27.101 11.7232C26.6047 12.0112 26.2188 12.4225 25.9431 12.9572C25.6674 13.4919 25.5295 14.1362 25.5295 14.904V23.5004H20.1534Z"
                fill="white"
              />
              <path
                d="M34.1037 29.8757L34.3656 25.79L36.2955 25.8311C36.7366 25.8586 37.0812 25.8311 37.3707 25.7352C37.6464 25.6392 37.8669 25.461 38.0324 25.2142C38.1978 24.9674 38.3218 24.6383 38.4183 24.227L38.6389 23.4867L32.2841 6.96576H37.9083L40.3758 14.6984C40.6928 15.7541 40.9961 16.8098 41.2718 17.8792C41.5475 18.9486 41.8232 20.0317 42.0989 21.1285H40.6653C40.941 20.0317 41.2167 18.9349 41.4924 17.8655C41.7818 16.796 42.0851 15.7404 42.4297 14.6984L44.9661 6.96576H50.5352L43.4085 25.694C43.05 26.6675 42.6089 27.4627 42.0989 28.1071C41.5889 28.7514 40.9685 29.2176 40.2517 29.5329C39.5349 29.8483 38.6665 29.9991 37.6602 29.9991C36.6539 29.9991 36.4471 29.9991 35.8406 29.9717C35.2203 29.9442 34.6413 29.9168 34.1037 29.8757Z"
                fill="white"
              />
              <path
                d="M63.1759 6.96576V11.0651H51.8034V6.96576H63.1759ZM54.4915 2.59217H59.8675V18.0574C59.8675 18.5647 59.9778 18.9211 60.1846 19.1131C60.3914 19.3187 60.7911 19.4147 61.3563 19.4147C61.9215 19.4147 61.9215 19.4147 62.3075 19.4147C62.6934 19.4147 62.9691 19.4147 63.1346 19.3873L63.2862 23.4455C62.9278 23.4455 62.4729 23.5141 61.9077 23.5278C61.3425 23.5415 60.7636 23.5552 60.1846 23.5552C58.2409 23.5552 56.8211 23.1713 55.8837 22.4036C54.9601 21.6358 54.4915 20.4567 54.4915 18.8526V2.59217Z"
                fill="white"
              />
              <path
                d="M71.2125 14.4242V23.5141H65.8364V0.480784H71.1849V11.3393H70.4405C70.9368 9.91347 71.6536 8.77552 72.6047 7.92548C73.5559 7.07544 74.8103 6.63671 76.368 6.63671C77.9257 6.63671 78.6011 6.89721 79.442 7.40449C80.2967 7.92548 80.9446 8.65213 81.4132 9.62556C81.8681 10.5853 82.1025 11.7369 82.1025 13.0806V23.5004H76.7264V14.1637C76.7264 13.1902 76.4921 12.4499 76.0234 11.9426C75.5547 11.4216 74.893 11.1748 74.0246 11.1748C73.1561 11.1748 72.9631 11.2982 72.5358 11.5313C72.1085 11.7644 71.7914 12.1208 71.5571 12.6007C71.3227 13.0806 71.2125 13.6838 71.2125 14.4105V14.4242Z"
                fill="white"
              />
              <path
                d="M85.5211 23.5004V6.96576H90.7318V9.89976H90.7869C91.104 8.84407 91.5727 8.06258 92.2343 7.58272C92.8822 7.10286 93.7507 6.86979 94.8121 6.86979C95.8735 6.86979 95.3497 6.86979 95.5978 6.8835C95.846 6.8835 96.0665 6.91092 96.2871 6.92463V11.3805C96.0803 11.3668 95.7633 11.3393 95.3497 11.3119C94.9362 11.2982 94.5364 11.2845 94.1642 11.2845C93.5163 11.2845 92.9512 11.4353 92.4549 11.7232C91.9586 12.0112 91.5727 12.4225 91.297 12.9572C91.0213 13.4919 90.8834 14.1362 90.8834 14.904V23.5004H85.5073H85.5211Z"
                fill="white"
              />
              <path
                d="M106.295 23.8569C104.558 23.5004 103.028 23.5004 101.732 22.7875C100.436 22.0745 99.43 21.0737 98.7132 19.7849C97.9964 18.4961 97.638 16.988 97.638 15.2468C97.638 13.5056 97.9964 12.0112 98.7132 10.7224C99.43 9.43361 100.436 8.43276 101.732 7.70612C103.028 6.97947 104.558 6.623 106.295 6.623C108.032 6.623 109.548 6.97947 110.844 7.70612C112.14 8.43276 113.146 9.43361 113.863 10.7224C114.58 12.0112 114.938 13.5193 114.938 15.2468C114.938 16.9743 114.58 18.4961 113.863 19.7849C113.146 21.0737 112.14 22.0745 110.844 22.7875C109.548 23.5004 108.032 23.8569 106.295 23.8569ZM106.295 19.6615C106.929 19.6615 107.48 19.4833 107.963 19.1405C108.445 18.784 108.818 18.2905 109.093 17.6324C109.369 16.9743 109.493 16.1791 109.493 15.2742C109.493 14.3693 109.355 13.5467 109.093 12.8886C108.818 12.2442 108.445 11.7369 107.963 11.3942C107.48 11.0377 106.929 10.8732 106.295 10.8732C105.661 10.8732 105.082 11.0514 104.599 11.3942C104.117 11.7369 103.731 12.2442 103.469 12.8886C103.207 13.5467 103.069 14.3419 103.069 15.2742C103.069 16.2065 103.207 16.988 103.469 17.6461C103.731 18.3042 104.103 18.7978 104.599 19.1542C105.082 19.5107 105.647 19.6752 106.295 19.6752V19.6615Z"
                fill="white"
              />
              <path
                d="M9.16691 19.7986C7.3611 19.4147 6.01019 18.4824 5.72071 16.6041H17.3689C17.4792 15.9734 17.5481 15.1234 17.5481 14.3967C17.5481 9.09086 14.4465 6.41735 9.20827 6.41735C9.19449 6.41735 9.16692 6.41735 9.15313 6.41735V9.96832C9.20827 9.96832 9.26341 9.96832 9.31855 9.96832C11.4414 9.96832 12.5304 11.0514 12.5993 13.2039H9.15313H5.70692H0.510037C0.385974 13.8758 0.31705 14.6024 0.31705 15.3839C0.31705 21.0188 3.8184 23.7472 9.16691 24.0899V19.8123V19.7986Z"
                fill="white"
              />
              <path
                d="M136.043 6.623H122.63C121.549 6.623 120.672 7.49464 120.672 8.56987V21.91C120.672 22.9852 121.549 23.8569 122.63 23.8569H136.043C137.124 23.8569 138 22.9852 138 21.91V8.56987C138 7.49464 137.124 6.623 136.043 6.623Z"
                fill="white"
              />
              <path
                d="M126.214 19.7301C125.745 19.7301 125.332 19.6615 124.973 19.5107C124.615 19.3599 124.339 19.1268 124.132 18.8252C123.926 18.5235 123.829 18.1397 123.829 17.6735C123.829 17.2074 123.898 16.9606 124.036 16.6864C124.174 16.4122 124.367 16.1928 124.601 16.0146C124.835 15.8363 125.125 15.7129 125.456 15.617C125.787 15.521 126.131 15.4661 126.503 15.4661C126.917 15.4113 127.234 15.3702 127.482 15.329C127.73 15.2879 127.91 15.2194 128.02 15.1371C128.13 15.0548 128.185 14.9589 128.185 14.8218V14.7943C128.185 14.6847 128.158 14.6024 128.089 14.5201C128.02 14.4379 127.937 14.383 127.813 14.3419C127.22 14.2734 127.069 14.3008 126.945 14.3419C126.821 14.383 126.71 14.4653 126.641 14.5613C126.572 14.6572 126.517 14.7669 126.49 14.9177L124.091 14.8629C124.146 14.3693 124.298 13.9306 124.56 13.5741C124.822 13.2177 125.208 12.9435 125.69 12.7515C126.173 12.5596 126.779 12.4636 127.482 12.4636C128.185 12.4636 128.488 12.5184 128.902 12.6281C129.316 12.7378 129.66 12.9023 129.95 13.108C130.239 13.3136 130.446 13.5741 130.598 13.8758C130.749 14.1774 130.818 14.5201 130.818 14.904V19.6204H128.268V18.6332H128.24C128.089 18.9074 127.91 19.1268 127.717 19.2913C127.524 19.4558 127.289 19.5655 127.041 19.6341C126.793 19.7026 126.517 19.7438 126.214 19.7438V19.7301ZM127.082 18.0848C127.275 18.0848 127.455 18.0437 127.634 17.9751C127.813 17.9066 127.951 17.7969 128.075 17.6461C128.199 17.4953 128.24 17.3308 128.24 17.1114V16.5493C128.171 16.5767 128.102 16.6041 128.034 16.6178C127.965 16.6315 127.882 16.6589 127.799 16.6864C127.717 16.7138 127.62 16.7275 127.524 16.7412C127.427 16.7549 127.317 16.7823 127.193 16.8098C127.013 16.8372 126.848 16.892 126.724 16.9469C126.6 17.0017 126.49 17.1799 126.421 17.1799C126.421 17.1799 126.324 17.3856 126.324 17.4953C126.324 17.605 126.352 17.7283 126.421 17.8106C126.49 17.8929 126.572 17.9614 126.696 18.0163C126.821 18.0711 126.945 18.0848 127.096 18.0848H127.082Z"
                fill="#E52421"
              />
              <path
                d="M133.451 12.066C133.051 12.066 132.72 11.9426 132.459 11.7095C132.197 11.4765 132.073 11.1748 132.073 10.8184C132.073 10.4619 132.197 10.1603 132.459 9.92719C132.72 9.69411 133.051 9.57072 133.451 9.57072C133.851 9.57072 134.182 9.69411 134.444 9.92719C134.705 10.1603 134.829 10.4619 134.829 10.8184C134.829 11.1748 134.705 11.4765 134.444 11.7095C134.182 11.9426 133.851 12.066 133.451 12.066ZM132.141 19.6067V12.6007H134.774V19.6067H132.141Z"
                fill="#E52421"
              />
            </g>
            <defs>
              <clipPath id="clip_let_talk_logo_mobile">
                <rect width="138" height="30" fill="white" />
              </clipPath>
            </defs>
          </svg>
        </div>

        <h2
          ref={mobileHeadingRef}
          className="font-heading-4xl text-center text-white max-w-[1170px] leading-tight md:leading-[60px] text-[32px] md:text-[48px] select-text px-6 normal-case tracking-normal relative z-10"
        >
          {t(letsTalkTranslations.heading)}
        </h2>

        <div
          ref={mobileSubtextRef}
          className="text-center text-white max-w-[1170px] select-text px-6 relative z-10"
        >
          <span className="font-light text-[20px] md:text-[30px] leading-[30px] md:leading-[48px] opacity-90">
            {t(letsTalkTranslations.subheadingPrefix)}{' '}
          </span>
          <span className="font-bold text-[28px] md:text-[40px] leading-[36px] md:leading-[80px]">
            n8n
          </span>
        </div>

        <div ref={mobileButtonRef} className="relative z-10 mt-2 pointer-events-auto">
          <Button
            variant="white-outline"
            onClick={() =>
              navigateCtaHref(navTranslations.ctaHref || '#contact-modal', { openContact })
            }
          >
            {t(navTranslations.ctaLabel)}
          </Button>
        </div>
      </div>
    </div>
  )
}
