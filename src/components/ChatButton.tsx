'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Liquid } from 'liquid-gooey'
import { BorderBeam } from 'border-beam'
import { useBackdropContrast } from '@/hooks/useBackdropContrast'
import { useContactModal } from './ContactModal'
import { useSiteContent } from './SiteContentProvider'
import WhatsAppButton from './WhatsAppButton'
import ErythroConsultant, { type ConsultantCopy } from './ErythroConsultant'
import { whatsAppHref as buildWhatsAppHref } from '@/lib/phoneE164'

/**
 * Site-wide contact entry.
 *
 * When the AI consultant is on: a circular gradient launcher (same glow
 * language as the header AI Audit CTA) opens a full-screen panel.
 * When the CMS kill switch is off: the previous mail / Telegram / WhatsApp
 * fan remains so visitors can still get in touch (PIT-089).
 */

const FAN_RADIUS = 84
const MAIL_ANGLE_DEG = 90
const TG_ANGLE_DEG = 45
const WA_ANGLE_DEG = 0

function fanOffset(open: boolean, angleDeg: number, inward: number) {
  if (!open) return { x: 0, y: 0 }
  const rad = (angleDeg * Math.PI) / 180
  return {
    x: Math.round(inward * FAN_RADIUS * Math.sin(rad)),
    y: Math.round(-FAN_RADIUS * Math.cos(rad)),
  }
}

const COPY = {
  en: {
    trigger: 'Contact',
    triggerOpen: 'Close contact options',
    mail: 'Open contact form',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    consultant: 'AI consultant',
  },
  ru: {
    trigger: 'Связаться',
    triggerOpen: 'Закрыть варианты связи',
    mail: 'Открыть контактную форму',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    consultant: 'ИИ консультант',
  },
  he: {
    trigger: 'יצירת קשר',
    triggerOpen: 'סגירת אפשרויות יצירת קשר',
    mail: 'פתיחת טופס יצירת קשר',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    consultant: 'יועץ AI',
  },
} as const

function pickCopy(locale: string) {
  if (locale === 'ru' || locale === 'he') return COPY[locale]
  return COPY.en
}

function consultLocaleParam(locale: string) {
  return locale === 'ru' || locale === 'he' ? locale : 'en'
}

const SparklesIcon = ({ className = 'h-3.5 w-3.5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden
  >
    <path d="M9.5 3C9.5 8 5.5 11.5 1 11.5C5.5 11.5 9.5 15 9.5 20C9.5 15 13.5 11.5 18 11.5C13.5 11.5 9.5 8 9.5 3Z" />
    <path d="M17.5 2C17.5 5 15 6.5 12.5 6.5C15 6.5 17.5 8 17.5 11C17.5 8 20 6.5 22.5 6.5C20 6.5 17.5 5 17.5 2Z" />
    <path d="M16.5 14C16.5 16.5 14.5 18 12.5 18C14.5 18 16.5 19.5 16.5 22C16.5 19.5 18.5 18 20.5 18C18.5 18 16.5 16.5 16.5 14Z" />
  </svg>
)

function ChatIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M4.5 3.75A2.25 2.25 0 0 0 2.25 6v8.25A2.25 2.25 0 0 0 4.5 16.5h.75v2.69c0 .62.74.95 1.2.54L10.2 16.5h9.3A2.25 2.25 0 0 0 21.75 14.25V6A2.25 2.25 0 0 0 19.5 3.75h-15Z" />
    </svg>
  )
}

function MailIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 15" fill="currentColor" aria-hidden>
      <path d="M18.611 0H0.639003C0.469567 0.000264627 0.307151 0.0677071 0.187365 0.18754C0.0675796 0.307372 0.0002009 0.469815 2.54918e-06 0.63925V1.92525C2.54918e-06 1.9845 0.0642526 2.0525 0.116753 2.08L9.56325 7.47575C9.58745 7.48958 9.61488 7.49674 9.64275 7.4965C9.67125 7.49663 9.69924 7.48903 9.72375 7.4745L18.8848 2.08525C18.9363 2.0565 19.0728 1.9805 19.124 1.9455C19.186 1.90325 19.25 1.865 19.25 1.78925V0.639C19.2497 0.469608 19.1823 0.307229 19.0626 0.187451C18.9428 0.0676724 18.7804 0.000264469 18.611 0ZM19.1703 3.86425C19.1457 3.85013 19.1178 3.84278 19.0895 3.84295C19.0612 3.84313 19.0334 3.85082 19.009 3.86525L13.8248 6.9155C13.8041 6.92754 13.7864 6.94407 13.773 6.96388C13.7596 6.98368 13.7509 7.00625 13.7474 7.0299C13.7439 7.05356 13.7458 7.07769 13.7529 7.10052C13.76 7.12334 13.7722 7.14427 13.7885 7.16175L18.9735 12.751C18.9883 12.7672 19.0064 12.7801 19.0265 12.7888C19.0466 12.7976 19.0683 12.8021 19.0903 12.802C19.1326 12.8019 19.1732 12.7851 19.2031 12.7551C19.2331 12.7252 19.2499 12.6846 19.25 12.6423V4.003C19.2501 3.97491 19.2427 3.94729 19.2287 3.92294C19.2147 3.89858 19.1946 3.87834 19.1703 3.86425ZM12.3308 7.93975C12.3061 7.91295 12.2731 7.8954 12.2371 7.89003C12.2011 7.88466 12.1644 7.8918 12.133 7.91025L10.055 9.133C9.93328 9.20342 9.79532 9.24093 9.6547 9.24185C9.51408 9.24277 9.37564 9.20707 9.253 9.13825L7.42425 8.0935C7.39473 8.07669 7.36062 8.0697 7.32686 8.07357C7.29311 8.07744 7.26146 8.09195 7.2365 8.115L0.292003 14.5565C0.273797 14.5735 0.259819 14.5946 0.251182 14.6179C0.242546 14.6413 0.23949 14.6664 0.242258 14.6912C0.245026 14.7159 0.253542 14.7397 0.267127 14.7606C0.280711 14.7815 0.298989 14.7989 0.320502 14.8115C0.428502 14.875 0.532753 14.9052 0.638753 14.9052H18.427C18.4581 14.9052 18.4885 14.896 18.5145 14.8789C18.5404 14.8618 18.5609 14.8375 18.5733 14.809C18.5856 14.7805 18.5893 14.7491 18.5841 14.7185C18.5789 14.6879 18.5648 14.6595 18.5438 14.6368L12.3308 7.93975ZM5.7085 7.353C5.72685 7.33597 5.74094 7.31487 5.74965 7.2914C5.75835 7.26793 5.76143 7.24275 5.75864 7.21787C5.75584 7.193 5.74725 7.16913 5.73354 7.14818C5.71984 7.12723 5.70142 7.10978 5.67975 7.09725L0.238253 3.98925C0.213968 3.97546 0.186489 3.96829 0.158564 3.96846C0.130639 3.96862 0.103246 3.97611 0.0791258 3.99019C0.0550052 4.00426 0.035002 4.02442 0.0211167 4.04865C0.00723134 4.07287 -4.93733e-05 4.10032 2.54918e-06 4.12825V12.2832C-0.000173643 12.3144 0.0087872 12.3449 0.0257758 12.371C0.0427645 12.3971 0.0670351 12.4177 0.0955838 12.4301C0.124133 12.4426 0.155706 12.4464 0.186396 12.4411C0.217086 12.4358 0.245546 12.4216 0.268253 12.4003L5.7085 7.353Z" />
    </svg>
  )
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.247-.694.247-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  )
}

function optionClass(open: boolean, overDark: boolean) {
  return `flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border bg-transparent shadow-none transition-all duration-300 ease-out ${
    overDark
      ? 'border-gold-500 text-gold-500 hover:bg-gold-500 hover:text-coal-900'
      : 'border-coal-900 text-coal-900 hover:bg-coal-900 hover:text-gold-500'
  } ${
    open ? 'pointer-events-auto opacity-100 scale-100' : 'pointer-events-none opacity-0 scale-50'
  }`
}

export default function ChatButton({
  locale = 'en',
  theme = 'dark',
}: {
  locale?: string
  theme?: 'light' | 'dark'
}) {
  const copy = pickCopy(locale)
  const { open: openModal } = useContactModal()
  const site = useSiteContent().siteSettings
  const [open, setOpen] = useState(false)
  const [consultOpen, setConsultOpen] = useState(false)
  const [consultantCopy, setConsultantCopy] = useState<ConsultantCopy | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const overDark = useBackdropContrast(containerRef, theme)

  const whatsAppHref = buildWhatsAppHref(site.phone || '') || ''
  const telegramHref = (site.telegram || '').trim()
  const consultantEnabled = consultantCopy?.enabled !== false

  useEffect(() => {
    let cancelled = false
    fetch(`/api/consult/copy?locale=${consultLocaleParam(locale)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConsultantCopy | null) => {
        if (cancelled || !data) return
        setConsultantCopy(data)
        if (data.enabled === false) setConsultOpen(false)
      })
      .catch(() => {
        /* keep the launcher visible; built-in copy is the fallback */
      })
    return () => {
      cancelled = true
    }
  }, [locale])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const inward = locale === 'he' ? 1 : -1
  const mailPos = fanOffset(open, MAIL_ANGLE_DEG, inward)
  const tgPos = fanOffset(open, TG_ANGLE_DEG, inward)
  const waPos = fanOffset(open, WA_ANGLE_DEG, inward)

  if (consultantEnabled) {
    return (
      <>
        <div
          // Lifted above the cookie bar while it is shown (`--cookie-consent-h`, PIT-185).
          className={`pointer-events-auto fixed bottom-[calc(18px+var(--cookie-consent-h,0px))] end-[18px] z-[70] overflow-visible p-4 -m-4 transition-[bottom] duration-300 lg:end-[32px] ${
            consultOpen ? 'invisible' : ''
          }`}
        >
          <div className="audit-beam-hue overflow-visible">
            <BorderBeam
              size="pulse-outside"
              colorVariant="colorful"
              duration={2.2}
              strength={1}
              brightness={1.35}
              theme="dark"
              className="overflow-visible"
            >
              <button
                type="button"
                onClick={() => setConsultOpen(true)}
                aria-label={copy.consultant}
                className="chat-launcher group relative flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-coal-950 bg-gradient-to-r from-violet-950 via-fuchsia-950 to-amber-950 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.08)] transition-all duration-300 hover:from-violet-900 hover:via-fuchsia-900 hover:to-amber-900 hover:border-white/25 hover:scale-105 active:scale-95 cursor-pointer select-none lg:h-[44px] lg:w-[44px] lg:bg-coal-950/80 lg:from-violet-950/75 lg:via-fuchsia-950/65 lg:to-amber-950/70 lg:backdrop-blur-md"
              >
                <SparklesIcon className="h-6 w-6 shrink-0 text-gold-200 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-12 drop-shadow-[0_0_6px_rgba(255,233,199,0.6)] lg:h-5 lg:w-5" />
              </button>
            </BorderBeam>
          </div>
        </div>

        <ErythroConsultant
          isOpen={consultOpen}
          onClose={() => setConsultOpen(false)}
          locale={locale}
          copy={consultantCopy}
        />
      </>
    )
  }

  return (
    <>
      <WhatsAppButton />

      <div
        ref={containerRef}
        data-contrast-ignore
        className="pointer-events-auto hidden lg:inline-flex fixed bottom-[calc(18px+var(--cookie-consent-h,0px))] end-[32px] z-[70] h-[44px] w-[44px] items-center justify-center select-none transition-[bottom] duration-300"
      >
        <Liquid
          blur={5}
          contrast={18}
          fill="transparent"
          shadow="none"
          filterPadding={160}
          className="relative h-[44px] w-[44px] overflow-visible"
        >
          <Liquid.Item
            x={mailPos.x}
            y={mailPos.y}
            transition="bouncy"
            className="absolute inset-0 flex h-[44px] w-[44px] items-center justify-center"
          >
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                openModal()
              }}
              tabIndex={open ? 0 : -1}
              className={optionClass(open, overDark)}
              aria-label={copy.mail}
              title={copy.mail}
            >
              <MailIcon className="h-[10.5px] w-[14px]" />
            </button>
          </Liquid.Item>

          <Liquid.Item
            x={tgPos.x}
            y={tgPos.y}
            transition="bouncy"
            delay={35}
            className="absolute inset-0 flex h-[44px] w-[44px] items-center justify-center"
          >
            {telegramHref ? (
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
                className={optionClass(open, overDark)}
                aria-label={copy.telegram}
                title={copy.telegram}
              >
                <TelegramIcon className="h-[18px] w-[18px]" />
              </a>
            ) : (
              <span className={optionClass(false, overDark)} aria-hidden />
            )}
          </Liquid.Item>

          <Liquid.Item
            x={waPos.x}
            y={waPos.y}
            transition="bouncy"
            delay={70}
            className="absolute inset-0 flex h-[44px] w-[44px] items-center justify-center"
          >
            {whatsAppHref ? (
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
                className={optionClass(open, overDark)}
                aria-label={copy.whatsapp}
                title={copy.whatsapp}
              >
                <WhatsAppIcon className="h-[18px] w-[18px]" />
              </a>
            ) : (
              <span className={optionClass(false, overDark)} aria-hidden />
            )}
          </Liquid.Item>

          <Liquid.Item
            x={0}
            y={0}
            className="absolute inset-0 z-10 flex h-[44px] w-[44px] items-center justify-center"
          >
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              aria-expanded={open}
              aria-haspopup="menu"
              aria-label={open ? copy.triggerOpen : copy.trigger}
              className={`group/chat relative flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border shadow-none transition-all duration-300 ${
                overDark
                  ? open
                    ? 'border-gold-500 bg-gold-500 text-coal-900'
                    : 'border-gold-500 bg-transparent text-gold-500 hover:bg-gold-500 hover:text-coal-900'
                  : open
                    ? 'border-coal-900 bg-coal-900 text-gold-500'
                    : 'border-coal-900 bg-transparent text-coal-900 hover:bg-coal-900 hover:text-gold-500'
              }`}
            >
              {!open && (
                <span
                  className={`pointer-events-none absolute inset-0 rounded-full animate-ping ${
                    overDark ? 'bg-gold-500/20' : 'bg-coal-900/20'
                  }`}
                />
              )}
              <ChatIcon className="relative h-[18px] w-[18px] transition-transform duration-200 group-hover/chat:scale-105" />
            </button>
          </Liquid.Item>
        </Liquid>
      </div>
    </>
  )
}
