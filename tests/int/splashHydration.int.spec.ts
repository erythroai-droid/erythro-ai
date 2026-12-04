/**
 * PIT-187: `SplashHost` must hydrate without a mismatch on every viewport / query.
 * The ISR-static HTML is rendered without `window` (no viewport, no `?fbclid=`), so the
 * hydration render may only use path rules; the rest applies right after hydration.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot, type Root } from 'react-dom/client'
import { act } from 'react'
import {
  MOBILE_QUICK_SPLASH_MQ,
  SPLASH_SKIP_BOOTSTRAP_SCRIPT,
  SPLASH_SKIP_HTML_ATTR,
  isSplashSkippedByBootstrap,
  shouldSkipSplashForPath,
} from '@/lib/splash'

const nav = vi.hoisted(() => ({ pathname: '/privacy', search: '' }))

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}))

// GSAP timelines are irrelevant here; keep the splash effect cheap and deterministic.
vi.mock('gsap', () => {
  const tl = { to: () => tl, fromTo: () => tl, set: () => tl, call: () => tl, kill: () => {} }
  const gsap = { set: () => {}, to: () => tl, timeline: () => tl, registerPlugin: () => {} }
  return { gsap, default: gsap }
})
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { refresh: () => {} } }))

import SplashHost from '@/components/SplashHost'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function mockViewport(mobile: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: mobile ? query === MOBILE_QUICK_SPLASH_MQ : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

/** What the ISR HTML holds: SplashHost rendered on the server (no client snapshot). */
function serverHtml(): string {
  return renderToString(React.createElement(SplashHost))
}

function runBootstrap() {
  new Function(SPLASH_SKIP_BOOTSTRAP_SCRIPT)()
}

let container: HTMLDivElement
let root: Root | null = null

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  document.documentElement.removeAttribute(SPLASH_SKIP_HTML_ATTR)
  window.__erythroSplashDone = false
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  act(() => root?.unmount())
  root = null
  container.remove()
  document.documentElement.removeAttribute(SPLASH_SKIP_HTML_ATTR)
})

async function hydrateAt(path: string, search: string, mobile: boolean) {
  nav.pathname = path
  // The server render never sees a viewport, and `force-static` pages render with empty
  // search params (useSearchParams() is filled only in the browser).
  nav.search = ''
  mockViewport(false)
  const html = serverHtml()
  nav.search = search
  window.history.replaceState(null, '', `${path}${search ? `?${search}` : ''}`)
  mockViewport(mobile)
  runBootstrap()
  container.innerHTML = html
  const errors: unknown[] = []
  await act(async () => {
    root = hydrateRoot(container, React.createElement(SplashHost), {
      onRecoverableError: (error) => errors.push(error),
    })
  })
  return { html, errors }
}

describe('shouldSkipSplashForPath (window-free rules)', () => {
  it('skips conversion and LP paths, keeps organic pages (any locale prefix)', () => {
    for (const p of ['/audit', '/audit/report/1', '/order/free-start', '/lp/audit/he', '/ru/audit']) {
      expect(shouldSkipSplashForPath(p)).toBe(true)
    }
    for (const p of ['/', '/privacy', '/he/privacy', '/blog/x', '/auditing']) {
      expect(shouldSkipSplashForPath(p)).toBe(false)
    }
  })

  it('isSplashSkippedByBootstrap reflects the pre-paint attribute', () => {
    expect(isSplashSkippedByBootstrap()).toBe(false)
    document.documentElement.setAttribute(SPLASH_SKIP_HTML_ATTR, '1')
    expect(isSplashSkippedByBootstrap()).toBe(true)
  })
})

describe('SplashHost hydration (PIT-187)', () => {
  it('mobile inner page: no mismatch, splash removed right after hydration', async () => {
    const { html, errors } = await hydrateAt('/privacy', '', true)
    expect(html).toContain('splash-bg')
    expect(isSplashSkippedByBootstrap()).toBe(true)
    expect(errors).toEqual([])
    expect(container.querySelector('.splash-bg')).toBeNull()
    expect(window.__erythroSplashDone).toBe(true)
  })

  it('paid click on a desktop inner page: no mismatch, no splash', async () => {
    const { errors } = await hydrateAt('/about', 'fbclid=abc', false)
    expect(errors).toEqual([])
    expect(container.querySelector('.splash-bg')).toBeNull()
  })

  it('desktop inner page: no mismatch, splash stays (brand intro)', async () => {
    const { errors } = await hydrateAt('/privacy', '', false)
    expect(errors).toEqual([])
    expect(isSplashSkippedByBootstrap()).toBe(false)
    expect(container.querySelector('.splash-bg')).not.toBeNull()
  })

  it('conversion page: no splash on either side', async () => {
    const { html, errors } = await hydrateAt('/audit', '', true)
    expect(html).not.toContain('splash-bg')
    expect(errors).toEqual([])
  })
})
