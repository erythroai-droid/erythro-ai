import type { Metadata } from 'next'
import { LegalPageRoute, legalPageMetadata } from '@/lib/legalPageRoute'
import type { LocaleRouteParams } from '@/lib/routeLocale'

/**
 * Full Route Cache / CDN: static HTML with ISR (no cookies()/headers(), PIT-056).
 * EN: client-hydrated locale as before; RU/HE (behind LOCALE_ROUTES): SSR in the URL language.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

type Props = { params: LocaleRouteParams }

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return legalPageMetadata('accessibility', params)
}

export default function AccessibilityStatementPage({ params }: Props) {
  return <LegalPageRoute pageId="accessibility" params={params} />
}
