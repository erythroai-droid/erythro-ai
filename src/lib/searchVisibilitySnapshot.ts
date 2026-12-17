/**
 * Search visibility block for the client view (LP report).
 * The worker stores a compact copy on `auditSummary.searchVisibility` (runQaAuditor.js pickSearchVisibility).
 * This sanitizer keeps only what the audit tier shows in its HTML report: Free gets the counts,
 * the checked searches and the AI sources for one search; the per-search table stays in paid tiers.
 */

export type SearchVisibilityTier = 'FREE' | 'DIAGNOSTIC' | 'PRO'

export type SearchVisibilityRow = {
  query: string
  lang: string
  position: number | null
  depthChecked: number
  aiOverview: boolean
  aiCitesSite: boolean
  /** Domains the Google AI answer cites; empty when unknown or hidden by the tier. */
  aiReferences: string[]
  /**
   * The audit knows the AI answer's sources for this search (before the tier hides them), so `aiCitesSite` is a fact.
   * Optional for snapshots made before this field.
   */
  aiSourcesKnown?: boolean
  /** Paid tiers only. */
  top3: string[]
}

export type SearchVisibilitySnapshot = {
  tier: SearchVisibilityTier
  checkedDate: string | null
  googleDomain: string | null
  country: string | null
  location: string | null
  brand: string | null
  /** Non-brand searches. */
  rows: SearchVisibilityRow[]
  /** Search by the business name; paid tiers only. */
  brandRow: SearchVisibilityRow | null
  /** Domains that most often rank instead of the site; Pro only. */
  competitors: { domain: string; count: number }[]
}

const MAX_ROWS = 45

function str(v: unknown, max = 200): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

function domainList(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  for (const item of v) {
    const raw = typeof item === 'string' ? item : (item as { domain?: unknown } | null)?.domain
    const d = str(raw, 120)
    if (d && /^[\p{L}\p{N}.-]+$/u.test(d)) out.push(d.toLowerCase())
    if (out.length >= max) break
  }
  return out
}

function parseTier(v: unknown): SearchVisibilityTier {
  const t = String(v ?? '').toUpperCase()
  return t === 'PRO' || t === 'DIAGNOSTIC' ? t : 'FREE'
}

function parseRow(raw: unknown, paid: boolean): { row: SearchVisibilityRow; brand: boolean } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const query = str(r.query)
  if (!query) return null
  const pos = Number(r.position)
  const depth = Number(r.depthChecked)
  const row: SearchVisibilityRow = {
    query,
    lang: str(r.lang, 8) || '',
    position: Number.isFinite(pos) && pos > 0 ? Math.round(pos) : null,
    depthChecked: Number.isFinite(depth) && depth > 0 ? Math.round(depth) : 10,
    aiOverview: Boolean(r.aiOverview),
    aiCitesSite: Boolean(r.aiCitesSite),
    aiReferences: domainList(r.aiReferences, 5),
    top3: paid ? domainList(r.top3, 3) : [],
  }
  row.aiSourcesKnown = row.aiOverview && row.aiReferences.length > 0
  return { row, brand: Boolean(r.brand) }
}

export function searchVisibilityFromAuditSummary(summary: unknown): SearchVisibilitySnapshot | null {
  if (!summary || typeof summary !== 'object') return null
  const sv = (summary as { searchVisibility?: unknown }).searchVisibility
  if (!sv || typeof sv !== 'object') return null
  const s = sv as Record<string, unknown>
  if (s.status !== 'OK' || !Array.isArray(s.queries)) return null

  const tier = parseTier(s.tier)
  const paid = tier !== 'FREE'
  const parsed = s.queries
    .slice(0, MAX_ROWS + 3)
    .map((q) => parseRow(q, paid))
    .filter((p): p is { row: SearchVisibilityRow; brand: boolean } => p !== null)

  let rows: SearchVisibilityRow[] = parsed
    .filter((p) => !p.brand)
    .slice(0, MAX_ROWS)
    .map((p) => p.row)
  if (rows.length === 0) return null

  if (tier === 'FREE') {
    // Free names AI sources for one search only, as in the Free HTML report.
    const firstListed = rows.findIndex((r) => r.aiOverview && r.aiReferences.length > 0)
    rows = rows.map((r, i) => (i === firstListed ? r : { ...r, aiReferences: [] }))
  } else if (tier === 'DIAGNOSTIC') {
    rows = rows.map((r) => ({ ...r, aiReferences: [] }))
  }

  const brandRow = (paid && parsed.find((p) => p.brand)?.row) || null

  const market = s.market && typeof s.market === 'object' ? (s.market as Record<string, unknown>) : {}
  const sum = s.summary && typeof s.summary === 'object' ? (s.summary as Record<string, unknown>) : {}
  const competitors =
    tier === 'PRO' && Array.isArray(sum.competitors)
      ? sum.competitors
          .map((c) => {
            const o = c as { domain?: unknown; count?: unknown } | null
            const domain = domainList([o?.domain], 1)[0]
            const count = Number(o?.count)
            return domain && Number.isFinite(count) ? { domain, count: Math.round(count) } : null
          })
          .filter((c): c is { domain: string; count: number } => c !== null)
          .slice(0, 8)
      : []

  return {
    tier,
    checkedDate: str(s.checkedDate, 10),
    googleDomain: str(market.google_domain, 40),
    country: str(market.country, 8),
    location: str(market.location, 60),
    brand: paid ? str(s.brand, 80) : null,
    rows,
    brandRow,
    competitors,
  }
}
