'use client'

import React, { Suspense, useEffect, useRef, useSyncExternalStore } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import SplashScreen from '@/components/SplashScreen'
import {
  markSplashDone,
  requestQuickSplash,
  shouldSkipSplashForPath,
  shouldSkipSplashSurface,
  sweepOrphanedSplashPlates,
} from '@/lib/splash'

export { shouldSkipSplashSurface }

const subscribeNever = () => () => {}

/**
 * `false` on the server and during the hydration render, `true` right after (React re-renders
 * with the client snapshot without a hydration mismatch). No setState-in-effect.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  )
}

/**
 * Site-wide splash host. Quick brand splash on home (all viewports) and on
 * organic inner routes on **desktop**. Mobile inner routes skip for LCP.
 * Ads LPs, /audit, /order/* and paid ad clicks always skip.
 *
 * The layout shell is ISR-static: its HTML cannot know the query (`?fbclid=`), the host or the
 * viewport. So the hydration render decides with path-only rules ({@link shouldSkipSplashForPath})
 * — exactly what the server did — and the full rules ({@link shouldSkipSplashSurface} with
 * `useSearchParams()`) apply right after hydration. Deciding on `window` in the first render made
 * every mobile inner page fail hydration (React #418, PIT-187); skipping only on the client
 * without a pre-paint hide used to orphan `.splash-bg` (PIT-126 — the bootstrap still covers it).
 */
function SplashHostInner() {
  const pathname = usePathname() || '/'
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const hydrated = useHydrated()
  const prevPath = useRef(pathname)
  const skipSplash = hydrated
    ? shouldSkipSplashSurface(pathname, search ? `?${search}` : '')
    : shouldSkipSplashForPath(pathname)

  if (prevPath.current !== pathname) {
    if (!skipSplash) requestQuickSplash()
    prevPath.current = pathname
  }

  useEffect(() => {
    if (!skipSplash) return
    markSplashDone()
    sweepOrphanedSplashPlates()
  }, [skipSplash])

  if (skipSplash) return null

  return <SplashScreen key={pathname} hydrating={!hydrated} />
}

export default function SplashHost() {
  return (
    <Suspense fallback={null}>
      <SplashHostInner />
    </Suspense>
  )
}
