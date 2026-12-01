/**
 * PIT-189: a DB error must not leave an empty blog cached. `unstable_cache` stores whatever the
 * wrapped function resolves with (and never a rejection), so the loader has to throw and the
 * `[]` fallback has to live outside the cache.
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

const payloadState = { fail: true }
const doc = {
  id: 1,
  slug: 'hello',
  status: 'published',
  publishedAt: '2026-11-01T00:00:00.000Z',
  title: { en: 'Hello', ru: 'Привет' },
  excerpt: { en: 'E' },
  body: { en: { root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'x' }] }] } } },
}
vi.mock('@/lib/payloadStatic', () => ({
  getPayloadLocal: async () => {
    if (payloadState.fail) {
      throw new Error('cannot connect to Postgres: remaining connection slots are reserved')
    }
    return { find: async () => ({ docs: [doc] }) }
  },
}))

const { getCachedPublishedBlogPosts, getBlogPostBySlug } = await import('@/lib/blogCms')

beforeEach(() => {
  store.clear()
  payloadState.fail = true
})

describe('getCachedPublishedBlogPosts (PIT-189)', () => {
  it('DB error → [] for this request only; the next request gets the posts', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await getCachedPublishedBlogPosts()).toEqual([])
    expect(store.size).toBe(0) // nothing cached for the failed read
    payloadState.fail = false
    const posts = await getCachedPublishedBlogPosts()
    expect(posts.map((p) => p.slug)).toEqual(['hello'])
    expect(store.size).toBe(1)
    expect(errors).toHaveBeenCalled()
    errors.mockRestore()
  })

  it('a good list stays cached when the DB fails later', async () => {
    payloadState.fail = false
    await getCachedPublishedBlogPosts()
    payloadState.fail = true
    expect((await getBlogPostBySlug('hello'))?.slug).toBe('hello')
  })
})
