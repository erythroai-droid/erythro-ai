'use client'

import React, { useEffect, useRef, useState } from 'react'
import { mainSiteUrlWithLang, type AuditLpLocale } from '@/lib/auditLp'
import { trackLeakLp } from '@/lib/leakLpAnalytics'

type Lang = 'en' | 'ru' | 'he'
/**
 * `label`: project name (shown on the slide, sent to GA4). `slug`: the portfolio case the slide links to (/portfolio/{slug}).
 * `end`: seconds where the cut ends; the render has empty black frames after it, so the slider moves on there.
 */
type PromoVideo = { src: string; label: string; slug: string; end?: number }

/**
 * Promo videos (16:9) shown while the audit runs. Each locale has its own list;
 * for now every locale plays the same EN cuts — replace per locale when localized renders exist.
 * Files live in /public/videos/promo.
 * Order: fuller device-fills first; Coffee last (large black stage around the laptop).
 */
const EN_CUTS: PromoVideo[] = [
  { src: '/videos/promo/ember-1920x1080-en.mp4', label: 'EMBER Steakhouse', slug: 'ember' },
  { src: '/videos/promo/ora60a-1920x1080-en.mp4', label: 'ORA 60A', slug: 'ora-60a' },
  { src: '/videos/promo/consulting-1920x1080-en.mp4', label: 'PSB Consulting', slug: 'psb-consulting' },
  // Black from 41.93 s to the end (50.05 s).
  { src: '/videos/promo/rosso-1920x1080.mp4', label: 'Rosso Garage', slug: 'rosso-garage', end: 41.75 },
  // Black from 13.43 s to the end (18.04 s).
  { src: '/videos/promo/coffee-1920x1080-en.mp4', label: 'ORIGIN Coffee', slug: 'origin-coffee', end: 13.25 },
]
export const LEAK_PROMO_VIDEOS: Record<Lang, PromoVideo[]> = {
  en: EN_CUTS,
  ru: EN_CUTS,
  he: EN_CUTS,
}

const COPY: Record<'title' | 'prev' | 'next' | 'slide' | 'soundOn' | 'soundOff' | 'viewCase' | 'newTab', Record<Lang, string>> = {
  viewCase: { en: 'View case', ru: 'Смотреть кейс', he: 'לצפייה בפרויקט' },
  newTab: { en: 'opens in a new tab', ru: 'откроется в новой вкладке', he: 'ייפתח בכרטיסייה חדשה' },
  soundOn: { en: 'Turn sound on', ru: 'Включить звук', he: 'הפעלת סאונד' },
  soundOff: { en: 'Turn sound off', ru: 'Выключить звук', he: 'השתקת סאונד' },
  title: {
    en: 'While we check your site — a few of our projects',
    ru: 'Пока идёт проверка — несколько наших проектов',
    he: 'בזמן שאנחנו בודקים את האתר — כמה מהפרויקטים שלנו',
  },
  prev: { en: 'Previous video', ru: 'Предыдущее видео', he: 'הסרטון הקודם' },
  next: { en: 'Next video', ru: 'Следующее видео', he: 'הסרטון הבא' },
  slide: { en: 'Video', ru: 'Видео', he: 'סרטון' },
}

/** 16:9 video slider for the waiting screen: autoplays muted, goes to the next video when one ends. */
export default function LeakPromoSlider({ locale }: { locale: AuditLpLocale }) {
  const lang = (['en', 'ru', 'he'].includes(locale) ? locale : 'en') as Lang
  const videos = LEAK_PROMO_VIDEOS[lang]
  const [index, setIndex] = useState(0)
  const ref = useRef<HTMLVideoElement>(null)
  const count = videos.length
  const go = (step: number) => setIndex((i) => (i + step + count) % count)

  // Sound on by default. The waiting screen follows a form submit, so the page usually has user activation
  // and browsers allow audible autoplay; if one refuses, fall back to muted and let the viewer turn sound on.
  const [muted, setMuted] = useState(false)
  const mutedRef = useRef(muted)
  mutedRef.current = muted

  // One <video> element for all slides (src changes, the element stays), so no detached player can keep
  // playing sound in the background. Start each video from the beginning when the slide changes.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = mutedRef.current
    void v.play().catch(() => {
      v.muted = true
      setMuted(true)
      void v.play().catch(() => {})
    })
  }, [index])

  // A cut with `end` moves on at that time instead of playing its black tail. Checked on every video frame
  // (requestVideoFrameCallback, rAF where missing); `timeupdate` (~4/s) is only the fallback for throttled frames.
  const end = videos[index]?.end
  const finishRef = useRef<() => void>(() => {})
  useEffect(() => {
    const v = ref.current
    if (!v || !end) return
    let done = false
    let frameId = 0
    const useVfc = typeof v.requestVideoFrameCallback === 'function'
    const check = () => {
      if (done || v.currentTime < end) return false
      done = true
      // Freeze on the last good frame: the next src arrives after a re-render, and meanwhile playback would reach black.
      v.pause()
      finishRef.current()
      return true
    }
    const onFrame = () => {
      if (check()) return
      frameId = useVfc ? v.requestVideoFrameCallback(onFrame) : requestAnimationFrame(onFrame)
    }
    frameId = useVfc ? v.requestVideoFrameCallback(onFrame) : requestAnimationFrame(onFrame)
    v.addEventListener('timeupdate', check)
    return () => {
      v.removeEventListener('timeupdate', check)
      if (useVfc) v.cancelVideoFrameCallback(frameId)
      else cancelAnimationFrame(frameId)
    }
  }, [index, end])

  // The case opens in a new tab: pause while this tab is hidden (no sound behind the case page), resume on return.
  useEffect(() => {
    const onVisibility = () => {
      const v = ref.current
      if (!v) return
      if (document.hidden) v.pause()
      else if (v.paused && !v.ended) void v.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Stop playback and sound when the slider leaves the page (stage changes to ready / failed).
  useEffect(() => {
    const v = ref.current
    return () => {
      if (!v) return
      v.muted = true
      v.pause()
    }
  }, [])

  const toggleSound = () => {
    const v = ref.current
    const next = !muted
    setMuted(next)
    trackLeakLp('promo_video', { action: next ? 'sound_off' : 'sound_on', video: current.label })
    if (v) {
      v.muted = next
      if (v.paused) void v.play().catch(() => {})
    }
  }

  if (!count) return null
  const current = videos[index]
  const finish = () => {
    trackLeakLp('promo_video', { action: 'complete', video: current.label })
    go(1)
  }
  finishRef.current = finish

  return (
    <div className="lk-promo w-full">
      <p className="lk-promo-title m-0">{COPY.title[lang]}</p>
      <div className="lk-promo-frame relative w-full overflow-hidden" dir="ltr">
        <video
          ref={ref}
          src={current.src}
          className="absolute inset-0 size-full object-cover"
          playsInline
          preload="metadata"
          loop={count === 1}
          onEnded={finish}
          aria-label={`${COPY.slide[lang]} ${index + 1} / ${count}: ${current.label}`}
        />
        {/* The whole frame links to the case; the controls below sit on top of it. New tab keeps the audit waiting here. */}
        <a
          href={mainSiteUrlWithLang(`/portfolio/${current.slug}`, lang)}
          target="_blank"
          rel="noopener"
          className="lk-promo-link"
          aria-label={`${COPY.viewCase[lang]}: ${current.label} (${COPY.newTab[lang]})`}
          onClick={() => {
            trackLeakLp('promo_video', { action: 'open_case', video: current.label })
            ref.current?.pause()
          }}
        >
          <span className="lk-promo-case" dir={lang === 'he' ? 'rtl' : 'ltr'} data-rtl={lang === 'he' ? '' : undefined}>
            <span className="lk-promo-case-name">{current.label}</span>
            <span className="lk-promo-case-cta">
              {COPY.viewCase[lang]}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17 17 7M8 7h9v9" />
              </svg>
            </span>
          </span>
        </a>
        <button
          type="button"
          className="lk-promo-sound"
          aria-label={muted ? COPY.soundOn[lang] : COPY.soundOff[lang]}
          aria-pressed={!muted}
          onClick={toggleSound}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 5 6 9H3v6h3l5 4V5z" />
            {muted ? (
              <path d="m22 9-6 6M16 9l6 6" />
            ) : (
              <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
            )}
          </svg>
        </button>
        {count > 1 ? (
          <>
            <button type="button" className="lk-promo-arrow lk-promo-prev" aria-label={COPY.prev[lang]} onClick={() => {
                trackLeakLp('promo_video', { action: 'prev', video: current.label })
                go(-1)
              }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button type="button" className="lk-promo-arrow lk-promo-next" aria-label={COPY.next[lang]} onClick={() => {
                trackLeakLp('promo_video', { action: 'next', video: current.label })
                go(1)
              }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
            <div className="lk-promo-dots" role="tablist" aria-label={COPY.title[lang]}>
              {videos.map((v, i) => (
                <button
                  key={v.src}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`${COPY.slide[lang]} ${i + 1}: ${v.label}`}
                  className="lk-promo-dot"
                  onClick={() => {
                    trackLeakLp('promo_video', { action: 'dot', video: v.label })
                    setIndex(i)
                  }}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
