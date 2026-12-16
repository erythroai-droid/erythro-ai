#!/usr/bin/env node
/**
 * Search visibility check (stage 0 of docs/architecture/audit-search-visibility-plan.md).
 *
 * For each query: where the site ranks in Google of its market (top 10 / 20),
 * whether Google shows an AI Overview, whether that answer cites the site,
 * which domains hold the top 3, and whether the site is in the local (map) pack.
 *
 *   node scripts/search-visibility-check.mjs --site smartai.org.il --country il --lang he \
 *     --brand "Hanita Shoshan" "קורס בינה מלאכותית" "סדנת בינה מלאכותית"
 *   node scripts/search-visibility-check.mjs --site example.co.il --queries-file q.txt
 *   node scripts/search-visibility-check.mjs --account
 *
 * Options:
 *   --provider <name>      serpapi (default) | dataforseo
 *   --site <domain>        site to look for (subdomains count)          [required]
 *   --country <cc>         market: il (default), us, gb, ca, au, de, ua
 *   --lang <code>          search language: he (default for il), en, ru …
 *   --brand <text>         control brand query (optional)
 *   --queries-file <path>  one query per line (# comments allowed)
 *   --depth 10|20          how deep to look (default 20; SerpApi: page 2 only if not on page 1)
 *   --no-ai-fetch          SerpApi: no extra search on AI Overview page_token;
 *                          DataForSEO: no load_async_ai_overview (half price, may miss AI answers)
 *   --no-cache             ignore the 7-day cache of raw responses
 *   --out <path>           JSON result (default .cache/search-visibility/{site}-{date}.json)
 *   --dry-run              print request params, call nothing
 *   --account              print plan / balance of the provider (free call), then exit
 *
 * Keys (never printed):
 *   SerpApi    SERPAPI_KEY from env → repo .env.local → C:/agents/SEO-analytics/.env
 *              (override the last path with SERPAPI_ENV_FILE)
 *   DataForSEO DATAFORSEO_LOGIN + DATAFORSEO_PASSWORD (API access, not the site password)
 *              from env → repo .env.local
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CACHE_DIR = path.join(ROOT, '.cache', 'search-visibility')
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const SERPAPI_URL = 'https://serpapi.com/search.json'
const DFS_API = 'https://api.dataforseo.com/v3'
const DFS_LANGUAGE = { he: 'Hebrew', en: 'English', ru: 'Russian', de: 'German', uk: 'Ukrainian' }
const PROVIDERS = ['serpapi', 'dataforseo']
const DEFAULT_ENV_FILE = 'C:/agents/SEO-analytics/.env'

const MARKETS = {
  il: { google_domain: 'google.co.il', gl: 'il', location: 'Israel', lang: 'he', tz: 'Asia/Jerusalem' },
  us: { google_domain: 'google.com', gl: 'us', location: 'United States', lang: 'en', tz: 'America/New_York' },
  gb: { google_domain: 'google.co.uk', gl: 'uk', location: 'United Kingdom', lang: 'en', tz: 'Europe/London' },
  ca: { google_domain: 'google.ca', gl: 'ca', location: 'Canada', lang: 'en', tz: 'America/Toronto' },
  au: { google_domain: 'google.com.au', gl: 'au', location: 'Australia', lang: 'en', tz: 'Australia/Sydney' },
  de: { google_domain: 'google.de', gl: 'de', location: 'Germany', lang: 'de', tz: 'Europe/Berlin' },
  ua: { google_domain: 'google.com.ua', gl: 'ua', location: 'Ukraine', lang: 'uk', tz: 'Europe/Kyiv' },
}
/**
 * Platforms that show up in results and AI answers but are not the client's
 * competitors; kept in top3/top10/references, left out of summary.competitors.
 */
const NOT_COMPETITORS = new Set([
  'google.com', 'youtube.com', 'facebook.com', 'instagram.com', 'linkedin.com', 'tiktok.com',
  'x.com', 'twitter.com', 'reddit.com', 'wikipedia.org', 'he.wikipedia.org', 'en.wikipedia.org',
  'ru.wikipedia.org', 'quora.com', 'medium.com', 'pinterest.com', 'codelabs.developers.google.com',
  'support.google.com', 'microsoft.com', 'apple.com',
])

/** Calendar date (YYYY-MM-DD) in the market's time zone. */
function marketDate(date, tz) {
  return date.toLocaleDateString('sv-SE', { timeZone: tz || 'UTC' })
}

/** Google interface codes that differ from ISO 639-1. */
const GOOGLE_HL = { he: 'iw' }

function parseArgs(argv) {
  const opts = { provider: 'serpapi', country: 'il', depth: 20, aiFetch: true, cache: true, queries: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${a} needs a value`)
      return v
    }
    if (a === '--provider') opts.provider = next().toLowerCase()
    else if (a === '--site') opts.site = next()
    else if (a === '--country') opts.country = next().toLowerCase()
    else if (a === '--lang') opts.lang = next().toLowerCase()
    else if (a === '--brand') opts.brand = next()
    else if (a === '--queries-file') opts.queriesFile = next()
    else if (a === '--depth') opts.depth = Number(next())
    else if (a === '--out') opts.out = next()
    else if (a === '--no-ai-fetch') opts.aiFetch = false
    else if (a === '--no-cache') opts.cache = false
    else if (a === '--dry-run') opts.dryRun = true
    else if (a === '--account') opts.account = true
    else if (a === '-h' || a === '--help') opts.help = true
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`)
    else opts.queries.push(a)
  }
  return opts
}

function readEnvFile(file, name) {
  try {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m && m[1] === name) return m[2].replace(/^["']|["']$/g, '').trim() || null
    }
  } catch {
    /* file missing — try the next source */
  }
  return null
}

function loadKey() {
  return (
    process.env.SERPAPI_KEY?.trim() ||
    readEnvFile(path.join(ROOT, '.env.local'), 'SERPAPI_KEY') ||
    readEnvFile(process.env.SERPAPI_ENV_FILE || DEFAULT_ENV_FILE, 'SERPAPI_KEY')
  )
}

function loadDfsAuth() {
  const read = (name) => process.env[name]?.trim() || readEnvFile(path.join(ROOT, '.env.local'), name)
  const login = read('DATAFORSEO_LOGIN')
  const password = read('DATAFORSEO_PASSWORD')
  return login && password ? `Basic ${Buffer.from(`${login}:${password}`).toString('base64')}` : null
}

function normalizeDomain(input) {
  let s = String(input || '').trim().toLowerCase()
  if (!s) return ''
  if (!/^[a-z]+:\/\//.test(s)) s = `https://${s}`
  try {
    return new URL(s).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function hostOf(link) {
  return normalizeDomain(link)
}

function isSite(link, site) {
  const h = hostOf(link)
  return Boolean(h) && (h === site || h.endsWith(`.${site}`))
}

const stats = { apiCalls: 0, cacheHits: 0, costUsd: 0 }

function cacheFileFor(keyObj) {
  const cacheKey = createHash('sha1').update(JSON.stringify(keyObj)).digest('hex')
  return path.join(CACHE_DIR, 'raw', `${cacheKey}.json`)
}

/** Fresh cached response for this request, or null. Makes no API call. */
function readCached(keyObj, opts) {
  const cacheFile = cacheFileFor(keyObj)
  if (!opts.cache || !fs.existsSync(cacheFile)) return null
  if (Date.now() - fs.statSync(cacheFile).mtimeMs >= CACHE_TTL_MS) return null
  try {
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
  } catch {
    return null
  }
}

function writeCached(keyObj, data) {
  const cacheFile = cacheFileFor(keyObj)
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true })
  fs.writeFileSync(cacheFile, JSON.stringify(data))
}

/** Raw-response cache (7 days) keyed by the request without credentials. */
async function cached(keyObj, opts, fetcher) {
  const hit = readCached(keyObj, opts)
  if (hit) {
    stats.cacheHits++
    return hit
  }
  stats.apiCalls++
  const data = await fetcher()
  writeCached(keyObj, data)
  return data
}

async function serp(params, key, opts) {
  return cached(params, opts, () => serpFetch(params, key))
}

/**
 * Full AI Overview behind a page_token. SerpApi's page_token lives under a minute, so a token
 * from a cached search is useless ("token has expired"): with token = null, or when SerpApi
 * reports it expired, the search is repeated with no_cache=true for a live token (+1 search).
 */
async function fetchAiOverview(base, token, key) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!token) {
      stats.apiCalls++
      const fresh = await serpFetch({ ...base, no_cache: 'true' }, key)
      writeCached(base, fresh)
      token = fresh.ai_overview?.page_token
      if (!token) return fresh.ai_overview || null
    }
    try {
      stats.apiCalls++
      const full = await serpFetch({ engine: 'google_ai_overview', page_token: token }, key)
      return full.ai_overview || null
    } catch (e) {
      if (attempt === 0 && /token has expired/i.test(e.message)) {
        token = null
        continue
      }
      throw e
    }
  }
  return null
}

async function serpFetch(params, key) {
  const url = `${SERPAPI_URL}?${new URLSearchParams({ ...params, api_key: key })}`
  let res
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  } catch (e) {
    throw new Error(`SerpApi request failed: ${e.name === 'TimeoutError' ? 'timeout' : e.message}`)
  }
  const data = await res.json().catch(() => ({}))
  // "no results" is a valid answer; other errors are not
  if (!res.ok || (data.error && !/hasn't returned any results/i.test(data.error))) {
    throw new Error(`SerpApi ${res.status}: ${data.error || res.statusText}`)
  }
  return data
}

/** DataForSEO Google Organic Live Advanced: one call returns organic, AI Overview, local pack. */
async function dfsSerp(task, auth, opts) {
  const data = await cached({ provider: 'dataforseo', ...task }, opts, async () => {
    let res
    try {
      res = await fetch(`${DFS_API}/serp/google/organic/live/advanced`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify([task]),
        signal: AbortSignal.timeout(120_000),
      })
    } catch (e) {
      throw new Error(`DataForSEO request failed: ${e.name === 'TimeoutError' ? 'timeout' : e.message}`)
    }
    const json = await res.json().catch(() => ({}))
    const t = json.tasks?.[0]
    if (!res.ok || json.status_code !== 20000 || !t || t.status_code !== 20000) {
      throw new Error(`DataForSEO ${t?.status_code || json.status_code || res.status}: ${t?.status_message || json.status_message || res.statusText}`)
    }
    stats.costUsd += Number(t.cost) || 0
    return t.result?.[0] || {}
  })
  return data
}

const GOOGLE_HOST = /(^|\.)google\.[a-z.]+$/

/**
 * Real domain of a DataForSEO item. Since late 2026 Google wraps result links in
 * google.co.il/goto?url=… (encrypted), so url/domain point at Google; the visible
 * breadcrumb ("https://site.co.il › path") still carries the real host.
 */
function dfsDomain(item) {
  const h = hostOf(item.url) || normalizeDomain(item.domain)
  if (h && !GOOGLE_HOST.test(h)) return h
  const crumb = String(item.breadcrumb || '').split('›')[0].trim()
  const fromCrumb = /^https?:\/\//.test(crumb) ? hostOf(crumb) : ''
  return fromCrumb && !GOOGLE_HOST.test(fromCrumb) ? fromCrumb : null
}

/** AI Overview references: resolved domains where possible, otherwise source names. */
function dfsAiRefs(aiItems) {
  const domains = new Set()
  const sources = new Set()
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (node.type === 'ai_overview_reference') {
      const d = dfsDomain(node)
      if (d) domains.add(d)
      else if (node.source) sources.add(String(node.source).trim())
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v)
  }
  walk(aiItems)
  return { domains: [...domains], sources: [...sources] }
}

/**
 * Does an AI Overview source name look like the site? Only the domain label
 * counts: a person's or brand name may be their YouTube or LinkedIn, not the site.
 */
function looksLikeSite(text, site) {
  const t = String(text || '').toLowerCase()
  const label = site.split('.')[0]
  return Boolean(t) && label.length >= 4 && t.includes(label)
}

async function checkQueryDfs(query, { brand }, ctx) {
  const { auth, opts, market, lang, site } = ctx
  const row = {
    query,
    brand,
    position: null,
    url: null,
    depth_checked: opts.depth,
    ai_overview: { present: false, fetched: opts.aiFetch, cites_site: false, references: [], sources: [] },
    top3: [],
    top10: [],
    local_pack: { present: false, site_in: false },
    error: null,
  }
  try {
    const result = await dfsSerp(
      {
        keyword: query,
        location_name: market.location,
        language_name: DFS_LANGUAGE[lang] || 'English',
        se_domain: market.google_domain,
        device: 'desktop',
        depth: opts.depth,
        load_async_ai_overview: opts.aiFetch,
      },
      auth,
      opts,
    )
    const items = Array.isArray(result.items) ? result.items : []
    const organic = items
      .filter((i) => i.type === 'organic')
      .sort((a, b) => (a.rank_group || 0) - (b.rank_group || 0))
    row.top10 = organic.filter((o) => o.rank_group <= 10).map(dfsDomain).filter(Boolean)
    row.top3 = row.top10.slice(0, 3)
    const hit = organic.find((o) => isSite(dfsDomain(o) || '', site) && o.rank_group <= opts.depth)
    if (hit) {
      row.position = hit.rank_group
      row.url = hit.url
    }
    const ai = items.filter((i) => i.type === 'ai_overview')
    if (ai.length) {
      row.ai_overview.present = true
      const refs = dfsAiRefs(ai)
      row.ai_overview.references = refs.domains
      row.ai_overview.sources = refs.sources
      row.ai_overview.cites_site =
        refs.domains.some((d) => isSite(d, site)) || refs.sources.some((n) => looksLikeSite(n, site))
    }
    const local = items.filter((i) => i.type === 'local_pack')
    if (local.length) {
      row.local_pack.present = true
      row.local_pack.site_in = local.some((p) => isSite(dfsDomain(p) || '', site))
    }
  } catch (e) {
    row.error = e.message
  }
  return row
}

function localPlaces(data) {
  const lr = data.local_results
  if (!lr) return []
  if (Array.isArray(lr)) return lr
  return Array.isArray(lr.places) ? lr.places : []
}

function refsDomains(aiOverview) {
  const refs = Array.isArray(aiOverview?.references) ? aiOverview.references : []
  return [...new Set(refs.map((r) => hostOf(r.link)).filter(Boolean))]
}

async function checkQuery(query, { brand }, ctx) {
  const { key, opts, market, hl, site } = ctx
  const base = {
    engine: 'google',
    q: query,
    google_domain: market.google_domain,
    gl: market.gl,
    hl,
    location: market.location,
  }
  const row = {
    query,
    brand,
    position: null,
    url: null,
    depth_checked: 10,
    ai_overview: { present: false, fetched: false, cites_site: false, references: [] },
    top3: [],
    top10: [],
    local_pack: { present: false, site_in: false },
    error: null,
  }
  try {
    const p1FromCache = Boolean(readCached(base, opts))
    const p1 = await serp(base, key, opts)
    const organic1 = p1.organic_results || []
    row.top10 = organic1.slice(0, 10).map((o) => hostOf(o.link)).filter(Boolean)
    row.top3 = row.top10.slice(0, 3)
    const hit1 = organic1.findIndex((o) => isSite(o.link, site))
    if (hit1 >= 0) {
      row.position = hit1 + 1
      row.url = organic1[hit1].link
    } else if (opts.depth >= 20) {
      const p2 = await serp({ ...base, start: 10 }, key, opts)
      row.depth_checked = 20
      const organic2 = p2.organic_results || []
      const hit2 = organic2.findIndex((o) => isSite(o.link, site))
      if (hit2 >= 0) {
        row.position = 10 + hit2 + 1
        row.url = organic2[hit2].link
      }
    }

    let ai = p1.ai_overview
    if (ai) {
      row.ai_overview.present = true
      if (!ai.text_blocks && !ai.references && ai.page_token && opts.aiFetch) {
        // The resolved AI Overview is cached by the search itself, not by the short-lived token
        const aiKey = { ...base, _resolved: 'ai_overview' }
        let full = readCached(aiKey, opts)
        if (full) {
          stats.cacheHits++
        } else {
          try {
            full = await fetchAiOverview(base, p1FromCache ? null : ai.page_token, key)
            if (full) writeCached(aiKey, full)
          } catch (e) {
            row.ai_overview.fetch_error = e.message
          }
        }
        if (full) {
          ai = full
          row.ai_overview.fetched = true
        }
      }
      row.ai_overview.references = refsDomains(ai)
      row.ai_overview.cites_site = row.ai_overview.references.some((d) => isSite(d, site))
    }

    const places = localPlaces(p1)
    if (places.length) {
      row.local_pack.present = true
      row.local_pack.site_in = places.some((pl) => isSite(pl.links?.website || pl.website || '', site))
    }
  } catch (e) {
    row.error = e.message
  }
  return row
}

function summarize(rows, site) {
  const generic = rows.filter((r) => !r.brand && !r.error)
  const brandRow = rows.find((r) => r.brand && !r.error)
  const counts = new Map()
  for (const r of generic) {
    const seen = new Set([...r.top10, ...r.ai_overview.references])
    for (const d of seen) if (!isSite(d, site) && !NOT_COMPETITORS.has(d)) counts.set(d, (counts.get(d) || 0) + 1)
  }
  const competitors = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([domain, count]) => ({ domain, count }))
  const foundTop20 = generic.filter((r) => r.position !== null).length
  const brandPosition = brandRow ? brandRow.position : null
  return {
    total: generic.length,
    found_top10: generic.filter((r) => r.position !== null && r.position <= 10).length,
    found_top20: foundTop20,
    ai_overview_count: generic.filter((r) => r.ai_overview.present).length,
    ai_cites_site: generic.filter((r) => r.ai_overview.cites_site).length,
    local_pack_count: generic.filter((r) => r.local_pack.present).length,
    local_pack_site_in: generic.filter((r) => r.local_pack.site_in).length,
    competitors,
    brand_position: brandPosition,
    brand_only: brandPosition !== null && brandPosition <= 3 && foundTop20 === 0 && generic.length > 0,
    errors: rows.filter((r) => r.error).length,
  }
}

function printReport(result) {
  const { summary: s, queries } = result
  const out = []
  out.push(`\n[${result.provider}] ${result.site} · ${result.market.location} (${result.market.google_domain}, hl=${result.market.hl}) · ${result.checked_date}`)
  out.push('')
  for (const r of queries) {
    const pos = r.error ? 'ошибка' : r.position ? `#${r.position}` : `нет в топ-${r.depth_checked}`
    const ai = r.ai_overview.present ? (r.ai_overview.cites_site ? 'AI: цитирует сайт' : 'AI: без сайта') : 'AI: нет'
    const local = r.local_pack.present ? (r.local_pack.site_in ? ' · карта: есть' : ' · карта: нет сайта') : ''
    out.push(`${r.brand ? '[бренд] ' : ''}${r.query}`)
    out.push(`   ${pos} · ${ai}${local}${r.top3.length ? ` · топ-3: ${r.top3.join(', ')}` : ''}`)
    if (r.ai_overview.references.length) out.push(`   AI-ответ ссылается на: ${r.ai_overview.references.slice(0, 6).join(', ')}`)
    if (r.ai_overview.sources?.length) out.push(`   AI-ответ, источники (без домена): ${r.ai_overview.sources.slice(0, 6).join(', ')}`)
    if (r.error) out.push(`   ${r.error}`)
  }
  out.push('')
  out.push(`Найден в топ-10: ${s.found_top10} из ${s.total} · в топ-20: ${s.found_top20} из ${s.total}`)
  out.push(`AI-ответ Google: в ${s.ai_overview_count} из ${s.total}, цитирует сайт: в ${s.ai_cites_site}`)
  if (s.local_pack_count) out.push(`Блок с картой: в ${s.local_pack_count}, сайт в нём: в ${s.local_pack_site_in}`)
  if (s.brand_position !== undefined && queries.some((r) => r.brand)) {
    out.push(`Брендовый запрос: ${s.brand_position ? `#${s.brand_position}` : 'нет в выдаче'}${s.brand_only ? ' — сайт находят только по бренду' : ''}`)
  }
  if (s.competitors.length) out.push(`Чаще всего вместо сайта: ${s.competitors.slice(0, 6).map((c) => `${c.domain} (${c.count})`).join(', ')}`)
  out.push(
    result.provider === 'dataforseo'
      ? `DataForSEO: запросов ${result.usage.api_calls}, из кэша ${result.usage.cache_hits}, стоимость $${result.usage.cost_usd.toFixed(4)}`
      : `Поисков SerpApi потрачено: ${result.usage.api_calls}, из кэша: ${result.usage.cache_hits}`,
  )
  if (s.errors) out.push(`Ошибок: ${s.errors}`)
  console.log(out.join('\n'))
}

async function printAccount(key) {
  const res = await fetch(`https://serpapi.com/account.json?${new URLSearchParams({ api_key: key })}`)
  const a = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`SerpApi account ${res.status}: ${a.error || res.statusText}`)
  console.log(
    `План: ${a.plan_name ?? '—'} · поисков в месяц: ${a.searches_per_month ?? '—'} · ` +
      `использовано в этом месяце: ${a.this_month_usage ?? '—'} · осталось: ${a.total_searches_left ?? a.plan_searches_left ?? '—'}`,
  )
}

async function printDfsAccount(auth) {
  const res = await fetch(`${DFS_API}/appendix/user_data`, { headers: { Authorization: auth } })
  const j = await res.json().catch(() => ({}))
  const r = j.tasks?.[0]?.result?.[0]
  if (!res.ok || !r) throw new Error(`DataForSEO account ${res.status}: ${j.status_message || res.statusText}`)
  console.log(`Баланс DataForSEO: $${r.money?.balance ?? '—'} (всего пополнено $${r.money?.total ?? '—'})`)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0])
    return
  }
  if (!PROVIDERS.includes(opts.provider)) throw new Error(`Unknown --provider ${opts.provider}. Known: ${PROVIDERS.join(', ')}`)
  const dfs = opts.provider === 'dataforseo'
  const key = dfs ? null : loadKey()
  const auth = dfs ? loadDfsAuth() : null
  if (!opts.dryRun) {
    if (dfs && !auth) throw new Error('DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD not found (env, .env.local)')
    if (!dfs && !key) throw new Error('SERPAPI_KEY not found (env, .env.local, SEO-analytics/.env)')
  }
  if (opts.account) return dfs ? printDfsAccount(auth) : printAccount(key)

  const site = normalizeDomain(opts.site)
  if (!site) throw new Error('--site is required')
  const market = MARKETS[opts.country]
  if (!market) throw new Error(`Unknown --country ${opts.country}. Known: ${Object.keys(MARKETS).join(', ')}`)
  if (![10, 20].includes(opts.depth)) throw new Error('--depth must be 10 or 20')
  const lang = opts.lang || market.lang
  const hl = GOOGLE_HL[lang] || lang

  if (opts.queriesFile) {
    const lines = fs.readFileSync(opts.queriesFile, 'utf8').split(/\r?\n/)
    opts.queries.push(...lines.map((l) => l.trim()).filter((l) => l && !l.startsWith('#')))
  }
  const queries = [...new Set(opts.queries.map((q) => q.trim()).filter(Boolean))]
  if (!queries.length) throw new Error('Give at least one query (arguments or --queries-file)')

  const list = queries.map((q) => ({ q, brand: false }))
  if (opts.brand) list.push({ q: opts.brand.trim(), brand: true })

  if (opts.dryRun) {
    for (const { q, brand } of list) {
      console.log(JSON.stringify({ engine: 'google', q, google_domain: market.google_domain, gl: market.gl, hl, location: market.location, brand }))
    }
    console.log(
      dfs
        ? `${list.length} запросов DataForSEO, depth ${opts.depth}, AI-ответ ${opts.aiFetch ? 'с подгрузкой (×2 цены)' : 'без подгрузки'}`
        : `До ${list.length * (opts.depth >= 20 ? 2 : 1)} поисков + по одному на AI-ответ с page_token (+1, если выдача из кэша)`,
    )
    return
  }

  const ctx = { key, auth, opts, market, hl, lang, site }
  const rows = []
  for (const { q, brand } of list) {
    process.stderr.write(`· ${q}\n`)
    rows.push(dfs ? await checkQueryDfs(q, { brand }, ctx) : await checkQuery(q, { brand }, ctx))
  }

  const now = new Date()
  const result = {
    version: 1,
    provider: opts.provider,
    checked_at: now.toISOString(),
    checked_date: marketDate(now, market.tz),
    site,
    market: { country: opts.country, google_domain: market.google_domain, gl: market.gl, hl, location: market.location, tz: market.tz },
    depth: opts.depth,
    queries: rows,
    summary: summarize(rows, site),
    usage: { api_calls: stats.apiCalls, cache_hits: stats.cacheHits, cost_usd: Number(stats.costUsd.toFixed(6)) },
  }

  const outFile = opts.out
    ? path.resolve(opts.out)
    : path.join(CACHE_DIR, `${site}-${result.checked_date}${dfs ? '-dataforseo' : ''}.json`)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`)
  printReport(result)
  console.log(`JSON: ${path.relative(ROOT, outFile) || outFile}`)
}

main().catch((e) => {
  console.error(`[search-visibility] ${e.message}`)
  process.exit(1)
})
