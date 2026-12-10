import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ADMIN_ROUTE,
  isUnderRoute,
  normalizeAdminRoute,
  withAdminRoute,
} from '@/lib/adminRoute'

describe('normalizeAdminRoute', () => {
  it('falls back to /admin when unset or empty', () => {
    expect(normalizeAdminRoute(undefined)).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('')).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('  /  ')).toBe(DEFAULT_ADMIN_ROUTE)
  })

  it('accepts one safe segment, trims slashes, lowercases', () => {
    expect(normalizeAdminRoute(' /Panel-x7_q/ ')).toBe('/panel-x7_q')
  })

  it('rejects nested paths, odd characters, too short and site sections', () => {
    expect(normalizeAdminRoute('a/b')).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('pa nel')).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('ab')).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('api')).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('blog')).toBe(DEFAULT_ADMIN_ROUTE)
    expect(normalizeAdminRoute('admin')).toBe(DEFAULT_ADMIN_ROUTE)
  })
})

describe('isUnderRoute', () => {
  it('matches whole segments only', () => {
    expect(isUnderRoute('/admin', '/admin')).toBe(true)
    expect(isUnderRoute('/admin/login', '/admin')).toBe(true)
    expect(isUnderRoute('/administrator', '/admin')).toBe(false)
  })
})

describe('withAdminRoute', () => {
  it('keeps links when the admin is on /admin', () => {
    expect(withAdminRoute('/admin/collections/users', '/admin')).toBe('/admin/collections/users')
    expect(withAdminRoute('/admin/collections/users', undefined)).toBe('/admin/collections/users')
  })

  it('swaps the /admin prefix for the live route', () => {
    expect(withAdminRoute('/admin', '/panel-x7')).toBe('/panel-x7')
    expect(withAdminRoute('/admin/collections/users?where[a]=1', '/panel-x7')).toBe(
      '/panel-x7/collections/users?where[a]=1',
    )
  })

  it('leaves other links alone', () => {
    expect(withAdminRoute('/administrator', '/panel-x7')).toBe('/administrator')
    expect(withAdminRoute('/api/users', '/panel-x7')).toBe('/api/users')
  })
})
