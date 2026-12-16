/**
 * Run Java QA_Auditor (Playwright) and return HTML + scorecard.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

const DEFAULT_QA_DIR = '/app/QA_Auditor'

/**
 * @param {string} planSlug
 * @returns {{ tier: 'FREE'|'DIAGNOSTIC'|'PRO', folder: string, pageCap: number }}
 */
export function planToTier(planSlug) {
  const slug = String(planSlug || 'audit-free').toLowerCase()
  // Manual uses the Pro lab as baseline; expert brief is delivered offline.
  if (slug.includes('manual') || slug.includes('pro')) {
    return { tier: 'PRO', folder: 'pro', pageCap: 10 }
  }
  if (slug.includes('diagnostic')) return { tier: 'DIAGNOSTIC', folder: 'diagnostic', pageCap: 5 }
  return { tier: 'FREE', folder: 'free', pageCap: 1 }
}

/**
 * Scorecard keys written by AuditCollector.calculateExecutiveScorecard → short names.
 * Returns undefined unless all five scales are numbers, so partial data is never stored.
 * @param {Record<string, unknown>} card
 */
export function pickPillars(card) {
  const map = {
    speed: card?.speed_mobile_ux,
    leads: card?.lead_gen_forms,
    seo: card?.seo_visibility,
    security: card?.security_stability,
    ai: card?.ai_visibility,
  }
  const out = {}
  for (const [key, value] of Object.entries(map)) {
    const n = Number(value)
    if (value == null || !Number.isFinite(n)) return undefined
    out[key] = Math.round(Math.min(100, Math.max(0, n)))
  }
  return out
}

/**
 * Compact PageSpeed / Lighthouse snapshot for the leak calculator (CWV table + why copy).
 * Reads `pagespeed_insights` from audit_data.json. Undefined when neither device succeeded.
 * @param {Record<string, unknown>} raw
 */
export function pickPagespeed(raw) {
  const psi = raw?.pagespeed_insights
  if (!psi || typeof psi !== 'object') return undefined

  const metricDisplay = (metrics, key) => {
    if (!metrics || typeof metrics !== 'object') return null
    const info = metrics[key]
    if (info == null) return null
    if (typeof info === 'string') {
      const t = info.trim()
      return t || null
    }
    if (typeof info === 'object') {
      const display = info.displayValue != null ? String(info.displayValue).trim() : ''
      if (display) return display.replace(/\s+/g, ' ')
      if (info.value != null) {
        const v = String(info.value).trim()
        return v || null
      }
    }
    return null
  }

  const asScore = (v) => {
    const n = Number(v)
    return Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n))) : null
  }

  const pickDevice = (block) => {
    if (!block || typeof block !== 'object') return null
    if (block.status != null && String(block.status) !== 'SUCCESS') return null
    const scores = block.scores && typeof block.scores === 'object' ? block.scores : {}
    const metrics = block.metrics && typeof block.metrics === 'object' ? block.metrics : {}
    const out = {
      performance: asScore(scores.performance),
      accessibility: asScore(scores.accessibility),
      bestPractices: asScore(scores.best_practices),
      seo: asScore(scores.seo),
      fcp: metricDisplay(metrics, 'FCP'),
      lcp: metricDisplay(metrics, 'LCP'),
      cls: metricDisplay(metrics, 'CLS'),
      tbt: metricDisplay(metrics, 'TBT'),
      speedIndex: metricDisplay(metrics, 'Speed Index'),
      tti: metricDisplay(metrics, 'TTI'),
    }
    return Object.values(out).some((v) => v != null && v !== '') ? out : null
  }

  const mobile = pickDevice(psi.mobile)
  const desktop = pickDevice(psi.desktop)
  if (!mobile && !desktop) return undefined
  return { mobile: mobile || null, desktop: desktop || null }
}

/**
 * Compact search visibility block for the submission (admin, letters later):
 * status, quota, summary and per-query rows without raw SERP data.
 */
export function pickSearchVisibility(sv) {
  if (!sv || typeof sv !== 'object') return undefined
  const rows = []
  for (const lang of Array.isArray(sv.languages) ? sv.languages : []) {
    for (const r of Array.isArray(lang.queries) ? lang.queries : []) {
      if (!r || r.error) continue
      rows.push({
        query: r.query,
        lang: r.lang,
        brand: Boolean(r.brand),
        position: r.position ?? null,
        depthChecked: r.depth_checked,
        aiOverview: Boolean(r.ai_overview?.present),
        aiCitesSite: Boolean(r.ai_overview?.cites_site),
        aiReferences: (r.ai_overview?.references || []).slice(0, 5),
        top3: r.top3 || [],
      })
    }
  }
  return {
    status: sv.status,
    reason: sv.reason ?? null,
    tier: sv.tier,
    checkedDate: sv.checked_date ?? null,
    market: sv.market ?? null,
    brand: sv.brand ?? null,
    summary: sv.summary ?? null,
    usage: sv.usage ?? null,
    quota: sv.quota ?? null,
    queries: rows,
  }
}

/** Paid commercial packs email a PDF; Free is HTML-only. */
export function planAttachesPdf(planSlug) {
  const { tier } = planToTier(planSlug)
  return tier === 'DIAGNOSTIC' || tier === 'PRO'
}

/**
 * @param {{
 *   targetUrl: string,
 *   reportLang?: string,
 *   planSlug?: string,
 *   timeoutMs?: number,
 * }} input
 */
export async function runQaAuditor(input) {
  const qaDir = process.env.QA_AUDITOR_DIR?.trim() || DEFAULT_QA_DIR
  const { tier, folder, pageCap } = planToTier(input.planSlug)
  const reportLang = normalizeLang(input.reportLang || 'en')
  const targetUrl = input.targetUrl?.trim()
  if (!targetUrl) throw new Error('TARGET_URL required')

  const timeoutMs = Number(input.timeoutMs || process.env.QA_AUDITOR_TIMEOUT_MS || 900_000)

  const env = {
    ...process.env,
    TARGET_URL: targetUrl,
    REPORT_LANG: reportLang,
    AUDIT_TIER: tier,
    AGENT_BROWSE_MAX_PAGES: String(pageCap),
    // Site locales to probe; keep small for free, broader for higher tiers
    LOCALES: pageCap <= 1 ? reportLang : 'en,ru,he',
  }

  console.log(
    `[qa-auditor] start tier=${tier} lang=${reportLang} pages=${pageCap} url=${targetUrl}`,
  )

  await fs.mkdir(path.join(qaDir, 'reports'), { recursive: true })

  await execMaven(qaDir, env, timeoutMs)

  const htmlPath = path.join(qaDir, 'reports', folder, `audit-report_${reportLang}.html`)
  const jsonPath = path.join(qaDir, 'reports', 'audit_data.json')

  let html = ''
  try {
    html = await fs.readFile(htmlPath, 'utf8')
  } catch {
    // fallback: generic HTML from collector
    const fallback = path.join(qaDir, 'reports', 'audit-report.html')
    html = await fs.readFile(fallback, 'utf8')
  }

  let score = 0
  let grade = null
  let summary = { tier: tier.toLowerCase(), reportLang, pageCap }
  try {
    const raw = JSON.parse(await fs.readFile(jsonPath, 'utf8'))
    const card = raw?.executive_scorecard || {}
    score = Number(card.overall_score ?? 0) || 0
    grade = card.grade ?? null
    const detectedTechnologies = Array.isArray(raw.detected_technologies)
      ? raw.detected_technologies.map((t) => String(t || '').trim()).filter(Boolean)
      : []
    summary = {
      ...summary,
      grade,
      overallScore: score,
      targetUrl: raw.target_url || targetUrl,
      timestamp: raw.timestamp || null,
      // Five scorecard scales (0–100); read by the calculator LP via /api/audit/report/[id]
      pillars: pickPillars(card),
      // Lighthouse mobile+desktop for CWV table / why-copy on the leak LP
      pagespeed: pickPagespeed(raw),
      detectedTechnologies,
      // Not in the scorecard; report rendering comes in stage 2 of the search visibility plan
      searchVisibility: pickSearchVisibility(raw.search_visibility),
    }
  } catch (err) {
    console.warn('[qa-auditor] could not parse audit_data.json:', err?.message || err)
  }

  if (!html || html.length < 100) {
    throw new Error(`QA_Auditor produced empty HTML (expected ${htmlPath})`)
  }

  let pdf = null
  let pdfPath = path.join(qaDir, 'reports', folder, `audit-report_${reportLang}.pdf`)
  try {
    pdf = await fs.readFile(pdfPath)
  } catch {
    const fallbacks = [
      path.join(qaDir, 'reports', folder, `audit-report_${reportLang}.locked.pdf`),
      path.join(qaDir, 'reports', 'audit-report.pdf'),
      path.join(qaDir, 'reports', 'audit-report.locked.pdf'),
    ]
    for (const fallback of fallbacks) {
      try {
        pdf = await fs.readFile(fallback)
        pdfPath = fallback
        break
      } catch {
        /* try next */
      }
    }
  }

  // Prefer site-root static files in public/templates/figma-assets (reliable on Vercel).
  html = html
    .replace(/(?:\.\.\/)+templates\/figma-assets\//g, '/templates/figma-assets/')
    .replace(/\/api\/audit\/templates\/figma-assets\//g, '/templates/figma-assets/')
    .replace(/\/api\/audit\/assets\/figma-assets\//g, '/templates/figma-assets/')

  console.log(
    `[qa-auditor] done score=${score} grade=${grade} htmlBytes=${html.length} pdfBytes=${pdf?.length || 0}`,
  )
  return { html, pdf, score, grade, summary, htmlPath, pdfPath, jsonPath, tierFolder: folder }
}

function normalizeLang(lang) {
  const l = String(lang || 'en').toLowerCase()
  if (l.startsWith('ru')) return 'ru'
  if (l.startsWith('he') || l.startsWith('iw')) return 'he'
  return 'en'
}

function execMaven(cwd, env, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'mvn',
      ['-q', '-DskipTests', 'compile', 'exec:java', '-Dexec.mainClass=ai.erythro.AuditCollector'],
      {
        cwd,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )

    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (buf) => {
      const s = buf.toString('utf8')
      stdout += s
      process.stdout.write(s)
    })
    child.stderr.on('data', (buf) => {
      const s = buf.toString('utf8')
      stderr += s
      process.stderr.write(s)
    })

    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`QA_Auditor timed out after ${timeoutMs}ms`))
    }, timeoutMs)

    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stdout, stderr })
      else {
        reject(
          new Error(
            `QA_Auditor exited ${code}: ${(stderr || stdout).slice(-1500)}`,
          ),
        )
      }
    })
  })
}
