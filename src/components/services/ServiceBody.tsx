'use client'

import React, { useEffect, useRef } from 'react'
import Link from '@/components/LocaleLink'
import { RichText } from '@payloadcms/richtext-lexical/react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { tLocale, type ServicePage } from '@/lib/servicePages'
import { currencySymbol } from '@/lib/orderPlans'
import { isPriceOnRequest, priceOnRequestLabel } from '@/lib/priceOnRequest'
import BidiText from '@/components/BidiText'
import { isLexicalDoc, lexicalFromParagraphs, lexicalFromText, type LexicalDoc } from '@/lib/lexical'
import { useSiteContent } from '@/components/SiteContentProvider'
import { RelatedCases } from '@/components/RelatedLinks'
import type { PortfolioProject } from '@/lib/portfolioProjects'
import type { SiteLocale } from '@/lib/localePath'

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger)
}

interface ServiceBodyProps {
  service: ServicePage
  locale: string
  theme?: 'light' | 'dark'
  relatedCases?: Array<Pick<PortfolioProject, 'slug' | 'title'> & { locales?: SiteLocale[] }>
}

function pickLexical(
  rich: ServicePage['summaryRich'] | ServicePage['descriptionRich'],
  locale: string,
  fallback: LexicalDoc,
): LexicalDoc {
  if (rich && typeof rich === 'object') {
    const map = rich as Record<string, unknown>
    const candidate = map[locale] ?? map.en
    if (isLexicalDoc(candidate)) return candidate
  }
  return fallback
}

export default function ServiceBody({
  service,
  locale,
  theme = 'dark',
  relatedCases = [],
}: ServiceBodyProps) {
  const isLight = theme === 'light'
  const sectionRef = useRef<HTMLElement | null>(null)
  const title = tLocale(service.title, locale)
  const portfolioHref = useSiteContent().caseStudies.viewAllHref || '/portfolio'

  const summaryDoc = pickLexical(
    service.summaryRich,
    locale,
    lexicalFromText(tLocale(service.summary, locale)),
  )
  const descriptionDoc = pickLexical(
    service.descriptionRich,
    locale,
    lexicalFromParagraphs(service.description?.[locale] || service.description?.en || []),
  )

  const portfolioCta =
    locale === 'he' ? 'הפרויקטים שלנו' : locale === 'ru' ? 'НАШИ ПРОЕКТЫ' : 'OUR PROJECTS'
  const pricingHeading =
    locale === 'ru' ? 'Пакеты и цены' : locale === 'he' ? 'חבילות ומחירים' : 'Packages & pricing'

  useEffect(() => {
    if (!sectionRef.current) return

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia()

      mm.add('(min-width: 1024px)', () => {
        ScrollTrigger.create({
          id: 'service-body-pin',
          trigger: sectionRef.current,
          start: 'bottom bottom',
          end: '+=160%',
          pin: true,
          pinSpacing: false,
          invalidateOnRefresh: true,
        })
      })
    }, sectionRef)

    return () => ctx.revert()
  }, [])

  return (
    <section
      ref={sectionRef}
      id="service-body"
      data-menu-contrast={isLight ? 'light' : 'dark'}
      className={`relative z-20 w-full shadow-[0_-12px_30px_rgba(0,0,0,0.28)] ${
        isLight ? 'bg-[#f3f3f3] text-[#1e1e1e]' : 'dark-gradient-bg text-white'
      }`}
    >
      <div className="mx-auto flex w-full max-w-[1170px] flex-col gap-12 px-[30px] py-12 md:gap-16 md:py-16 lg:gap-20 lg:py-20">
        <h1 className="m-0 font-sans text-[28px] font-extralight uppercase tracking-[0.08em] md:text-[40px] md:tracking-[0.1em]">
          <span className="text-erythro-500">{title.charAt(0)}</span>
          <span>{title.slice(1)}</span>
        </h1>
        <div className="service-summary font-sans text-lg font-light leading-8 text-gold-500 md:text-xl [&_:is(h1,h2,h3,h4,h5,h6,p)]:m-0 [&_:is(h1,h2,h3,h4,h5,h6)+p]:mt-4 [&_p+_p]:mt-4 [&_a]:underline [&_strong]:font-semibold [&_em]:italic">
          <RichText data={summaryDoc as never} />
        </div>
        <div
          className={`service-description font-sans text-base font-light leading-7 md:text-lg md:leading-8 [&_:is(h1,h2,h3,h4,h5,h6,p)]:m-0 [&_p+_p]:mt-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:ps-5 [&_li]:my-1 [&_a]:underline [&_strong]:font-semibold [&_em]:italic ${
            isLight ? 'text-coal-900/85' : 'text-white/80'
          }`}
        >
          <RichText data={descriptionDoc as never} />
        </div>

        <div className="flex flex-col gap-6">
          <h2 className="m-0 font-sans text-[22px] font-extralight uppercase tracking-[0.08em] md:text-[28px]">
            <span className="text-erythro-500">{pricingHeading.charAt(0)}</span>
            <span>{pricingHeading.slice(1)}</span>
          </h2>
          <ul className="flex w-full flex-col border-t border-current/15">
            {service.offerings.map((offering) => {
              const name = tLocale(offering.name, locale)
              const desc = offering.description
                ? tLocale(offering.description, locale)
                : null
              const prefix = offering.pricePrefix
                ? tLocale(offering.pricePrefix, locale)
                : null
              const onRequest = isPriceOnRequest(offering.price)

              return (
                <li
                  key={name}
                  className={`flex flex-col gap-2 border-b border-current/15 py-6 md:flex-row md:items-end md:justify-between md:gap-10 ${
                    isLight ? 'border-coal-900/15' : 'border-white/15'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <h3 className="font-sans text-base font-bold uppercase tracking-[0.06em] md:text-lg">
                      {name}
                    </h3>
                    {desc ? (
                      <p
                        className={`font-sans text-sm font-light leading-6 ${
                          isLight ? 'text-gold-900' : 'text-gold-800'
                        }`}
                      >
                        {desc}
                      </p>
                    ) : null}
                  </div>
                  <p className="shrink-0 font-sans text-base tracking-[0.04em] md:text-lg">
                    {onRequest ? (
                      <span className="font-medium">{priceOnRequestLabel(locale)}</span>
                    ) : (
                      <>
                        {prefix ? <span className="opacity-60">{prefix} </span> : null}
                        <BidiText forceLtr>
                          {locale === 'he' ? (
                            <>
                              <span className="opacity-60">
                                {currencySymbol(service.currency || 'USD')}
                              </span>
                              <span className="font-medium">{offering.price}</span>
                            </>
                          ) : (
                            <>
                              <span className="font-medium">{offering.price}</span>
                              <span className="opacity-60">
                                {' '}
                                {currencySymbol(service.currency || 'USD')}
                              </span>
                            </>
                          )}
                        </BidiText>
                      </>
                    )}
                  </p>
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <Link
            href={portfolioHref}
            className={`inline-flex items-center justify-center gap-2 select-none font-button-base font-medium uppercase tracking-widest transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] focus:outline-none cursor-pointer active:scale-[0.97] active:duration-100 ${
              isLight
                ? 'rounded-[var(--xl,40px)] border border-[var(--gold-100,#fff)] bg-erythro-500 px-8 py-3 text-white hover:border-erythro-500 hover:bg-erythro-500 hover:shadow-[0_3px_20px_0_rgba(255,233,199,0.30)] active:bg-erythro-700 active:border-erythro-700 active:shadow-[0_2px_12px_0_rgba(229,36,33,0.45)]'
                : 'rounded-[var(--xl,40px)] border border-gold-500 bg-transparent px-8 py-3 text-gold-500 hover:border-[var(--Button-Primary-stroke-hover,#FFE9C7)] hover:bg-[var(--Button-Primary-hover,#FFE9C7)] hover:text-coal-900 hover:shadow-[0_3px_20px_0_var(--Buttons-Primary,rgba(255,233,199,0.30))] active:border-[var(--Button-Primary-stroke-hover,#FFE9C7)] active:bg-[var(--Button-Primary-hover,#FFE9C7)] active:text-coal-900 active:shadow-[0_3px_20px_0_var(--Buttons-Primary,rgba(255,233,199,0.30))]'
            }`}
          >
            {portfolioCta}
          </Link>
        </div>

        <RelatedCases locale={locale} theme={theme} cases={relatedCases} />
      </div>

      {/* Hold space after CTA so Let’s Talk doesn’t ride up immediately on scroll. */}
      <div
        className="h-20 w-full shrink-0 md:h-24 lg:h-[48vh] lg:min-h-[280px]"
        aria-hidden
      />
    </section>
  )
}
