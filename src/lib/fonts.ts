import { Heebo, Inter, Roboto_Mono } from 'next/font/google'

/**
 * Self-hosted via next/font — avoids a render-blocking fonts.googleapis.com request.
 *
 * One Inter for latin + cyrillic. `subsets` only picks what is preloaded: next/font
 * emits @font-face for every subset and unicode-range fetches cyrillic on `ru` only.
 * Do not add a second `Inter()` call (PIT-195): both get the family name "Inter", the
 * later non-preloaded latin face wins and the same 48 KB file is downloaded twice.
 */
export const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

/** Hashed Inter family only — strips next/font's Arial metric fallback. */
export const interLatinFamily = inter.style.fontFamily.split(',')[0]!.trim()

/**
 * Inter has no Hebrew subset in next/font — Heebo covers `he` headlines.
 * Layout adds `heebo.variable` on `<html>` for SSR `he`; `useSitePrefs` must
 * toggle the same class (and `--font-inter-latin`) on client locale switches.
 *
 * No metric fallback: Arial has no unicode-range and would paint Latin/digits
 * when Heebo is first in a stack (hero SVG probes).
 */
export const heebo = Heebo({
  subsets: ['hebrew'],
  weight: ['200', '300', '400', '500', '600', '700', '800', '900'],
  variable: '--font-heebo',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

/** Sparse UI (open menu, partners). One weight so we don't fetch 400+700. */
export const robotoMono = Roboto_Mono({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-roboto-mono',
  display: 'optional',
  preload: false,
})
