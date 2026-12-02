/**
 * PIT-189 (follow-up): CMS loaders in `cmsPages.ts` and the legal pages must not cache their
 * static fallback when the DB is down. `unstable_cache` stores resolved values only, so the
 * loaders throw and the fallback is applied outside the cache, for one request.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Next-like cache: resolved values are stored per key forever (revalidate: false), rejections are not.
const store = new Map<string, unknown>()
vi.mock('next/cache', () => ({
  unstable_cache:
    <T extends (...args: unknown[]) => Promise<unknown>>(fn: T, keyParts: string[] = []) =>
    async (...args: unknown[]) => {
      const key = JSON.stringify([keyParts, args])
      if (store.has(key)) return store.get(key)
      const value = await fn(...args)
      store.set(key, value)
      return value
    },
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}))

const db = { fail: true }
const docs: Record<string, unknown[]> = {
  'portfolio-projects': [
    { id: 99, slug: 'cms-case', title: { en: 'CMS case' }, description: { en: 'From CMS' } },
  ],
  services: [{ id: '2', slug: 'development', title: { en: 'CMS Development' } }],
}
const globals: Record<string, Record<string, unknown>> = {
  'legal-privacy': { title: { en: 'CMS Privacy', ru: 'CMS Политика', he: 'CMS פרטיות' } },
  'consultant-settings': { botRules: 'CMS rules', anonMessageLimit: 7 },
}
const fakePayload = {
  find: async ({ collection }: { collection: string }) => ({ docs: docs[collection] ?? [] }),
  findGlobal: async ({ slug }: { slug: string }) => globals[slug] ?? {},
}
async function connect() {
  if (db.fail) throw new Error('cannot connect to Postgres: remaining connection slots are reserved')
  return fakePayload
}
vi.mock('@/lib/payloadStatic', () => ({ getPayloadLocal: connect }))
vi.mock('payload', async (importOriginal) => ({
  ...(await importOriginal<typeof import('payload')>()),
  getPayload: connect,
}))

const { getCachedPortfolioProjectCards, getCachedServicePages } = await import('@/lib/cmsPages')
const { getCachedLegalPage } = await import('@/lib/legalPages.server')
const { PORTFOLIO_PROJECTS } = await import('@/lib/portfolioProjects')
const { SERVICE_PAGES } = await import('@/lib/servicePages')
const { legalPages } = await import('@/lib/legalPages')
const { getCachedAuditPage } = await import('@/lib/auditPage.server')
const { getCachedConsultantRules } = await import('@/lib/consultantKnowledge.server')

/** Cache entries whose key mentions `name` (other loaders may run along, e.g. pricing plans). */
const cachedFor = (name: string) => [...store.keys()].filter((key) => key.includes(name)).length

beforeEach(() => {
  store.clear()
  db.fail = true
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('cmsPages: static fallback is never cached (PIT-189)', () => {
  it('portfolio cards: DB error → static seed once, then the CMS list', async () => {
    const down = await getCachedPortfolioProjectCards()
    expect(down.map((p) => p.slug)).toEqual(PORTFOLIO_PROJECTS.map((p) => p.slug))
    expect(store.size).toBe(0)
    db.fail = false
    expect((await getCachedPortfolioProjectCards()).map((p) => p.slug)).toEqual(['cms-case'])
    expect(store.size).toBe(1)
  })

  it('services: DB error → static pages once, then the CMS list', async () => {
    expect(await getCachedServicePages()).toBe(SERVICE_PAGES)
    expect(store.size).toBe(0)
    db.fail = false
    const live = await getCachedServicePages()
    expect(live.map((s) => s.title.en)).toEqual(['CMS Development'])
  })

  it('a cached CMS list survives a later DB error', async () => {
    db.fail = false
    await getCachedPortfolioProjectCards()
    db.fail = true
    expect((await getCachedPortfolioProjectCards()).map((p) => p.slug)).toEqual(['cms-case'])
  })
})

describe('audit page + consultant: fallback is never cached (PIT-189)', () => {
  it('audit page: DB error → static page, not cached; DB back → cached CMS read', async () => {
    const down = await getCachedAuditPage()
    expect(down.pricing.plans.length).toBeGreaterThan(0)
    expect(cachedFor('audit-page')).toBe(0)
    db.fail = false
    await getCachedAuditPage()
    expect(cachedFor('audit-page')).toBe(1)
  })

  it('consultant rules: defaults once, then the CMS settings', async () => {
    const down = await getCachedConsultantRules('ru')
    expect(down).toMatchObject({ botRules: '', anonMessageLimit: 5 })
    expect(cachedFor('consultant-rules')).toBe(0)
    db.fail = false
    expect(await getCachedConsultantRules('ru')).toMatchObject({
      botRules: 'CMS rules',
      anonMessageLimit: 7,
    })
    expect(cachedFor('consultant-rules')).toBe(1)
  })
})

describe('legal pages: static fallback is never cached (PIT-189)', () => {
  it('DB error → static page once, then the CMS page', async () => {
    expect(await getCachedLegalPage('privacy')).toBe(legalPages.privacy)
    expect(store.size).toBe(0)
    db.fail = false
    expect((await getCachedLegalPage('privacy')).title.en).toBe('CMS Privacy')
    expect(store.size).toBe(1)
  })
})
