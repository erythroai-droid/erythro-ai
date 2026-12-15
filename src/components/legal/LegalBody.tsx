'use client'

import React from 'react'
import { useSiteContent } from '@/components/SiteContentProvider'
import {
  tLegal,
  tLegalList,
  withLegalDisplayEmail,
  type LegalPage,
} from '@/lib/legalPages'
import { SITE_TIME_ZONE } from '@/lib/siteTimeZone'

interface LegalBodyProps {
  page: LegalPage
  locale: string
  theme?: 'light' | 'dark'
}

function formatUpdatedAt(value: string, locale: string): string {
  try {
    const trimmed = value.trim()
    // Accept date-only (2026-07-29) or full ISO (2026-07-31T07:49:44.673Z)
    const date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? new Date(`${trimmed}T12:00:00`)
      : new Date(trimmed)

    if (Number.isNaN(date.getTime())) return trimmed

    // Fixed time zone: server (UTC) and browser must print the same day (PIT-188).
    return new Intl.DateTimeFormat(
      locale === 'he' ? 'he-IL' : locale === 'ru' ? 'ru-RU' : 'en-GB',
      { year: 'numeric', month: 'long', day: 'numeric', timeZone: SITE_TIME_ZONE },
    ).format(date)
  } catch {
    return value
  }
}

export default function LegalBody({ page, locale, theme = 'dark' }: LegalBodyProps) {
  const content = useSiteContent()
  const legalEmail = content.siteSettings.emailLegal || content.siteSettings.email
  const tx = (value: string) => withLegalDisplayEmail(value, legalEmail)
  const isLight = theme === 'light'
  const title = tLegal(page.title, locale)
  const bodyTone = isLight ? 'text-coal-900/85' : 'text-white/80'
  const headingTone = isLight ? 'text-coal-900' : 'text-white'
  const accentTone = isLight ? 'text-gold-900' : 'text-gold-500'

  return (
    <section
      id="legal-body"
      data-menu-contrast={isLight ? 'light' : 'dark'}
      className={`relative z-20 w-full shadow-[0_-12px_30px_rgba(0,0,0,0.28)] ${
        isLight ? 'bg-[#f3f3f3] text-[#1e1e1e]' : 'dark-gradient-bg text-white'
      }`}
    >
      {!isLight && (
        <div className="solution-section-noise absolute inset-0 z-[1] pointer-events-none" aria-hidden />
      )}

      <article className="relative z-10 mx-auto flex w-full max-w-[1170px] flex-col gap-10 px-[30px] py-12 md:gap-14 md:py-16 lg:gap-16 lg:py-20">
        <header className="flex flex-col gap-4">
          <h1
            lang={locale}
            className="m-0 max-w-full break-words font-sans text-[28px] font-extralight uppercase leading-[1.2] tracking-normal hyphens-auto md:text-[40px] md:tracking-[0.1em]"
          >
            <span className="text-erythro-500">{title.charAt(0)}</span>
            <span>{title.slice(1)}</span>
          </h1>
          <p className={`m-0 font-sans text-sm font-light tracking-[0.04em] md:text-base ${accentTone}`}>
            {tLegal(page.updatedLabel, locale)}: {formatUpdatedAt(page.updatedAt, locale)}
          </p>
          <p className={`m-0 w-full font-sans text-lg font-light leading-8 whitespace-normal md:text-xl md:leading-9 ${bodyTone}`}>
            {tx(tLegal(page.intro, locale))}
          </p>
        </header>

        <div className="flex flex-col gap-10 md:gap-12">
          {page.sections.map((section) => {
            const heading = tLegal(section.heading, locale)
            const paragraphs = tLegalList(section.paragraphs, locale).map(tx)
            const bullets = section.bullets ? tLegalList(section.bullets, locale).map(tx) : []

            return (
              <section key={heading} className="flex flex-col gap-4">
                <h2
                  className={`m-0 font-sans text-xl font-normal tracking-[0.04em] md:text-2xl ${headingTone}`}
                >
                  {heading}
                </h2>
                {paragraphs.map((p) => (
                  <p
                    key={p.slice(0, 48)}
                    className={`m-0 font-sans text-base font-light leading-7 md:text-lg md:leading-8 ${bodyTone}`}
                  >
                    {p}
                  </p>
                ))}
                {bullets.length > 0 && (
                  <ul
                    className={`m-0 list-disc space-y-2 ps-5 font-sans text-base font-light leading-7 md:text-lg md:leading-8 ${bodyTone}`}
                  >
                    {bullets.map((item) => (
                      <li key={item.slice(0, 48)}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>

        {page.closing && (
          <p
            className={`m-0 border-t pt-8 font-sans text-base font-light leading-7 md:text-lg ${
              isLight ? 'border-coal-900/10' : 'border-white/10'
            } ${accentTone}`}
          >
            {tx(tLegal(page.closing, locale))}
          </p>
        )}
      </article>

      {/* Mobile: 30px before Let’s Talk; +2rem offsets the next section’s -mt-8 */}
      <div className="h-[calc(30px+2rem)] w-full shrink-0 lg:hidden" aria-hidden />
    </section>
  )
}
