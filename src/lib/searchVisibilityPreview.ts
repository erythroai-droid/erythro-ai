import { searchVisibilityFromAuditSummary, type SearchVisibilitySnapshot } from '@/lib/searchVisibilitySnapshot'

/**
 * Dev-only sample for the LP `?preview=ready&sv=free|diagnostic|pro` view.
 * Shaped like the worker's `auditSummary.searchVisibility` and passed through the same sanitizer as the API.
 */
export function searchVisibilityPreview(tierParam: string | null): SearchVisibilitySnapshot | null {
  if (!tierParam) return null
  const tier = tierParam.toUpperCase()
  const pro = tier === 'PRO'
  const row = (query: string, lang: string, position: number | null, ai: boolean, cites: boolean, refs: string[], top3: string[], brand = false) => ({
    query, lang, brand, position, depthChecked: pro || tier === 'DIAGNOSTIC' ? 20 : 10,
    aiOverview: ai, aiCitesSite: cites, aiReferences: refs, top3,
  })
  const he = [
    row('מונית בתל אביב', 'he', null, true, false, ['gett.com', 'yango.com', 'easy.co.il'], ['gett.com', 'yango.com', 'easy.co.il']),
    row('מונית לנתב״ג', 'he', 14, true, false, ['taxi-israel.co.il', 'gett.com'], ['taxi-israel.co.il', 'gett.com', 'zap.co.il']),
    row('הזמנת מונית אונליין', 'he', null, false, false, [], ['gett.com', 'yango.com', 'facebook.com']),
    row('מונית 24 שעות', 'he', 7, true, true, ['fast-taxi.co.il', 'easy.co.il'], ['easy.co.il', 'b144.co.il', 'gett.com']),
    row('Fast Taxi', 'he', 1, false, false, [], ['fast-taxi.co.il', 'facebook.com', 'easy.co.il'], true),
  ]
  const en = [
    row('taxi tel aviv airport', 'en', null, true, false, ['tripadvisor.com', 'gett.com'], ['gett.com', 'tripadvisor.com', 'yango.com']),
    row('24 hour taxi israel', 'en', 18, true, false, [], ['gett.com', 'taxi-israel.co.il', 'yango.com']),
  ]
  const queries = tier === 'FREE' ? he.slice(0, 3) : pro ? [...he, ...en] : he
  return searchVisibilityFromAuditSummary({
    searchVisibility: {
      status: 'OK',
      tier,
      checkedDate: '2026-12-16',
      market: { country: 'il', google_domain: 'google.co.il', location: 'Israel' },
      brand: 'Fast Taxi',
      summary: { competitors: [{ domain: 'gett.com', count: 7 }, { domain: 'yango.com', count: 4 }, { domain: 'easy.co.il', count: 3 }] },
      queries,
    },
  })
}
