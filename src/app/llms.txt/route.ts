import { buildLlmsTxt } from '@/lib/llmsTxt'

/**
 * `/llms.txt` — was a static file in `public/`; now built at build time so the language versions
 * follow LOCALE_ROUTES (baked into the build, like hreflang and the sitemap).
 */
export const dynamic = 'force-static'

export function GET() {
  return new Response(buildLlmsTxt(), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
