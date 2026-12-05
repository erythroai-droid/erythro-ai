import type { AuditReportPublicPayload } from '@/lib/auditReport'
import type { AuditLpLocale } from '@/lib/auditLp'

/**
 * Public demo result for the AI-audit landing (“View sample HTML report”).
 *
 * Static on purpose: the old demo was a real CMS row (contact-submissions #271)
 * and broke when that row was deleted. The figures mirror the static Free sample
 * `public/samples/audit/free-{locale}.html` (erythro.ai, 27 Oct 2026), and
 * “Open Free report” opens that file.
 */
export const LEAK_LP_SAMPLE_QUERY = 'sample'

/** Old demo deep link (#271). Kept so links already sent or bookmarked still open the demo. */
const LEGACY_SAMPLE_REPORT = {
  submissionId: '271',
  token: 'nSfEylk0oFVPAXynYE_o8YVUA4HOT0z1',
} as const

export function isLeakLpSampleRequest(q: URLSearchParams): boolean {
  if (q.get(LEAK_LP_SAMPLE_QUERY) === '1') return true
  return (
    q.get('report') === LEGACY_SAMPLE_REPORT.submissionId &&
    q.get('k')?.trim() === LEGACY_SAMPLE_REPORT.token
  )
}

export const LEAK_LP_SAMPLE_WEBSITE = 'https://erythro.ai'

export function leakLpSampleReport(locale: AuditLpLocale): AuditReportPublicPayload {
  return {
    id: 0,
    orderId: 'SAMPLE',
    status: 'report_sent',
    auditScore: 87,
    pillars: { speed: 66, seo: 94, leads: 90, security: 100, ai: 100 },
    pagespeed: {
      mobile: {
        performance: 66,
        accessibility: 100,
        bestPractices: 100,
        seo: 100,
        fcp: '3.5 s',
        lcp: '6.2 s',
        cls: '0',
        tbt: null,
        speedIndex: null,
        tti: null,
      },
      desktop: {
        performance: 69,
        accessibility: 100,
        bestPractices: 96,
        seo: 100,
        fcp: '0.6 s',
        lcp: '1.8 s',
        cls: '0.001',
        tbt: null,
        speedIndex: null,
        tti: null,
      },
    },
    reportUrl: null,
    htmlPreview: null,
    readyHtmlUrl: `https://erythro.ai/samples/audit/free-${locale}.html`,
    website: LEAK_LP_SAMPLE_WEBSITE,
    updatedAt: null,
    createdAt: null,
  }
}
