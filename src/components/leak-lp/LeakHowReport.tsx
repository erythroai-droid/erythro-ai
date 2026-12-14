'use client'

import React from 'react'
import { useInView } from '@/components/leak-lp/motion'
import { auditCalcCopy, tCalc, type Localized } from '@/lib/auditCalcCopy'
import type { AuditLpLocale } from '@/lib/auditLp'
import { leakLpCopy as c } from '@/lib/leakLpCopy'
import { leakLpSampleReport } from '@/lib/leakLpSampleReport'

/**
 * "How it works": what the visitor gets — a dark gradient report card under the four steps.
 * Score and scales come from the public sample (erythro.ai), so they match the demo the link opens.
 */
export default function LeakHowReport({ locale, sampleHref }: { locale: AuditLpLocale; sampleHref: string }) {
  const t = (f: Localized) => tCalc(f, locale)
  const [ref, inView] = useInView<HTMLDivElement>()
  const { auditScore, pillars } = leakLpSampleReport(locale)
  if (!pillars) return null

  return (
    <div ref={ref} data-in={inView ? '' : undefined} className="lk-how-report rounded-[10px] border border-white/10 p-6 text-white sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-white/10 pb-5">
        <div>
          <h3 className="lk-bar m-0 !gap-4 text-xl leading-[1.25]">{t(c.howReportTitle)}</h3>
          <p className="m-0 mt-1 ps-[18px] text-[13px] leading-[1.5] text-white/65">
            {t(c.howReportExample)} <bdi dir="ltr">erythro.ai</bdi>
          </p>
        </div>
        <a
          href={sampleHref}
          target="_blank"
          rel="noopener noreferrer"
          data-ga="sample_report_how"
          className="inline-flex items-center gap-1.5 pt-1 text-[13px] font-medium leading-[1.5] text-white underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white"
        >
          {t(auditCalcCopy.sampleReport)}
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3.5 rtl:-scale-x-100">
            <path d="M5 3.5h7.5V11M12.5 3.5 3.5 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>

      <div className="grid grid-cols-1 gap-6 pt-5 sm:grid-cols-2 lg:grid-cols-[150px_minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-10">
        <div className="sm:col-span-2 lg:col-span-1">
          <span className="lk-label !text-white/60">{t(c.howReportScore)}</span>
          <p className="m-0 mt-2 flex w-fit items-baseline gap-1" dir="ltr">
            <span className="text-[56px] font-medium leading-none tracking-[-0.04em] tabular-nums">{auditScore}</span>
            <span className="text-[15px] text-white/60">/100</span>
          </p>
        </div>

        <div>
          <span className="lk-label !text-white/60">{t(c.howReportScales)}</span>
          <ul className="m-0 mt-2.5 flex list-none flex-col gap-2 p-0">
            {c.howReportPillars.map((p, i) => (
              <li key={p.key} className="grid grid-cols-[112px_minmax(0,1fr)_28px] items-center gap-3 text-[13px] leading-[1.5]">
                <span>{t(p.l)}</span>
                <span className="lk-how-bar" aria-hidden="true">
                  <span style={{ width: `${pillars[p.key]}%`, transitionDelay: `${i * 90}ms` }} />
                </span>
                <span className="text-end font-medium tabular-nums">{pillars[p.key]}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <span className="lk-label !text-white/60">{t(c.howReportPlan)}</span>
          <ol className="m-0 mt-2.5 flex list-none flex-col p-0">
            {c.howReportFixes.map((f, i) => (
              <li key={i} className="flex gap-3 border-t border-white/10 py-2 first:border-t-0 first:pt-0 last:pb-0">
                <span className="text-[13px] font-medium leading-[1.5] tabular-nums text-white/60">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-x-4 xl:flex-row xl:justify-between">
                  <span className="text-[13px] font-medium leading-[1.5]">{t(f.t)}</span>
                  <span className="shrink-0 text-[12px] leading-[1.6] text-white/65">{t(f.s)}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}
