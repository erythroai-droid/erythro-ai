import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'
import { normalizeAdminRoute } from './src/lib/adminRoute'

// First path segment of the Payload admin (`admin` or the private PAYLOAD_ADMIN_ROUTE).
// Header rules match the address the browser asked for (before the proxy rewrite),
// so the admin CSP must follow the private path. Read at build time: changing it needs a redeploy.
const ADMIN_SEGMENT = normalizeAdminRoute(process.env.PAYLOAD_ADMIN_ROUTE).slice(1)

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

/**
 * Public CSP: no 'unsafe-eval' in production (audit remediation). Inline scripts
 * (GA/Turnstile/Next) still need 'unsafe-inline' until a nonce pipeline ships.
 * `next dev` webpack uses eval-source-map — without 'unsafe-eval' client chunks
 * (e.g. SplashScreen) never hydrate and the SSR splash plate sticks forever.
 * Admin keeps a looser policy — Payload UI needs eval/inline.
 */
const isDev = process.env.NODE_ENV === 'development'
const SCRIPT_SRC_EVAL = isDev ? " 'unsafe-eval'" : ''

const PUBLIC_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${SCRIPT_SRC_EVAL} blob: https://www.googletagmanager.com https://www.google-analytics.com https://www.google.com https://www.google.co.il https://www.googleadservices.com https://googleads.g.doubleclick.net https://connect.facebook.net https://snap.licdn.com https://va.vercel-scripts.com https://challenges.cloudflare.com https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "frame-src https://challenges.cloudflare.com https://www.facebook.com https://*.facebook.com",
  "child-src https://challenges.cloudflare.com blob:",
  "worker-src 'self' blob:",
  // Public pages only talk to the r2.dev CDN for media; S3 API host is admin-only.
  // Apex + *.erythro.ai: ads LPs (audit-*.erythro.ai) open legal links / reports on the main host.
  // LinkedIn Insight Tag (src/lib/linkedinInsight.ts): script from snap.licdn.com, events to px.ads.linkedin.com.
  "connect-src 'self' https://erythro.ai https://*.erythro.ai https://px.ads.linkedin.com https://*.linkedin.com https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.google.com https://*.google.com https://www.google.co.il https://www.google.ru https://www.googleadservices.com https://googleads.g.doubleclick.net https://*.g.doubleclick.net https://stats.g.doubleclick.net https://pagead2.googlesyndication.com https://ad.doubleclick.net https://www.facebook.com https://connect.facebook.net https://*.facebook.com https://vitals.vercel-insights.com https://*.public.blob.vercel-storage.com https://*.r2.dev https://challenges.cloudflare.com https://cloudflareinsights.com",
  "media-src 'self' blob: https:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self' https://www.facebook.com https://*.facebook.com",
].join('; ')

const ADMIN_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://www.googletagmanager.com https://www.google-analytics.com https://www.google.com https://www.google.co.il https://www.googleadservices.com https://googleads.g.doubleclick.net https://connect.facebook.net https://va.vercel-scripts.com https://challenges.cloudflare.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "frame-src https://challenges.cloudflare.com https://www.facebook.com https://*.facebook.com",
  "child-src https://challenges.cloudflare.com blob:",
  "worker-src 'self' blob:",
  // Payload `clientUploads` PUTs straight to the R2 S3 API (not r2.dev). Without
  // this host, Chrome blocks the request and Payload shows "Failed to fetch".
  "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.google.com https://*.google.com https://www.google.co.il https://www.google.ru https://www.googleadservices.com https://googleads.g.doubleclick.net https://*.g.doubleclick.net https://stats.g.doubleclick.net https://pagead2.googlesyndication.com https://ad.doubleclick.net https://www.facebook.com https://connect.facebook.net https://*.facebook.com https://vitals.vercel-insights.com https://*.public.blob.vercel-storage.com https://*.r2.dev https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com https://cloudflareinsights.com",
  "media-src 'self' blob: https:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self' https://www.facebook.com https://*.facebook.com",
].join('; ')

/** Sample A44 HTML reports load Inter from Google Fonts + inline copy/filter scripts. */
const SAMPLE_REPORT_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self' mailto: tel:",
].join('; ')

/**
 * Client audit reports (`/api/audit/report/:id/html`) are the same A44 HTML as the samples:
 * Heebo / IBM Plex Mono from Google Fonts + inline scripts. Under the public CSP the font
 * stylesheet was blocked and Hebrew code comments fell back to Courier New (AUD-228).
 * Cloudflare injects its analytics beacon into HTML responses.
 */
const AUDIT_REPORT_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self' mailto: tel:",
].join('; ')

const SECURITY_HEADERS = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
] as const

/** Sitekey is public. Cloudflare dashboard often names it TURNSTILE_SITE_KEY. */
const turnstileSiteKey =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.TURNSTILE_SITE_KEY || ''

const nextConfig: NextConfig = {
  // Canonical is https://erythro.ai (no trailing slash). Inner `/about/` → 308 `/about`.
  // The HTTP homepage path is always `/`; do not 308 `/` to an empty path.
  trailingSlash: false,
  // Stop advertising stack via X-Powered-By (Next.js; Payload may still append — strip in middleware).
  poweredByHeader: false,
  // The consultant falls back to this markdown snapshot when Postgres is down.
  // Without tracing it, `docs/` is absent from the serverless bundle.
  outputFileTracingIncludes: {
    '/api/consult': ['./docs/consultant/erythro-knowledge-base.md'],
    // Read with tracing off (turbopackIgnore) — only these A44 report icons, not the whole project.
    '/api/audit/assets/[...path]': ['./public/templates/figma-assets/*'],
  },
  env: {
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: turnstileSiteKey,
    // Locale URL routes (/ru, /he): baked in at build so proxy, SSG and client agree.
    // Empty = off. Changing it needs a redeploy. See src/lib/localeRoutes.ts.
    NEXT_PUBLIC_LOCALE_ROUTES: process.env.LOCALE_ROUTES ?? process.env.NEXT_PUBLIC_LOCALE_ROUTES ?? '',
  },
  async redirects() {
    return [
      {
        source: '/portfolio/Interior',
        destination: '/portfolio/pro-interior',
        permanent: true,
      },
      {
        source: '/portfolio/interior',
        destination: '/portfolio/pro-interior',
        permanent: true,
      },
      {
        source: '/portfolio/next-project',
        destination: '/portfolio',
        permanent: true,
      },
      {
        source: '/order/ai-business-card',
        destination: '/order/ai-smart-card',
        permanent: true,
      },
      {
        source: '/order/audit-manual',
        destination: '/audit',
        permanent: true,
      },
      {
        source: '/order/manual',
        destination: '/audit',
        permanent: true,
      },
    ]
  },
  async headers() {
    return [
      {
        source: `/${ADMIN_SEGMENT}/:path*`,
        headers: [
          ...SECURITY_HEADERS,
          { key: 'Content-Security-Policy', value: ADMIN_CONTENT_SECURITY_POLICY },
        ],
      },
      {
        source: '/samples/audit/:path*',
        headers: [
          ...SECURITY_HEADERS,
          { key: 'Content-Security-Policy', value: SAMPLE_REPORT_CONTENT_SECURITY_POLICY },
        ],
      },
      {
        source: '/api/audit/report/:id/html',
        headers: [
          ...SECURITY_HEADERS,
          { key: 'Content-Security-Policy', value: AUDIT_REPORT_CONTENT_SECURITY_POLICY },
        ],
      },
      {
        source: `/((?!${ADMIN_SEGMENT}|samples/audit|api/audit/report/[^/]+/html).*)`,
        headers: [
          ...SECURITY_HEADERS,
          { key: 'Content-Security-Policy', value: PUBLIC_CONTENT_SECURITY_POLICY },
        ],
      },
      {
        source: '/sitemap.xml',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        ],
      },
    ]
  },
  // Tailwind CSS is small (~27 KiB). Inlining removes render-blocking <link>
  // round-trips that PSI estimates at ~1 s on Slow 4G (FCP/LCP).
  // Trade-off: CSS rides with HTML (no separate cache) — fine for atomic CSS.
  experimental: {
    inlineCss: true,
  },
  images: {
    // Next 16 only accepts quality 75 unless listed: ServicesSection uses 65, the hero 70
    // (HERO_IMAGE_QUALITY); anything else gets a 400 from /_next/image.
    qualities: [65, 70, 75],
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
      {
        pathname: '/images/**',
      },
    ],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
      {
        protocol: 'https',
        hostname: '*.r2.dev',
      },
      // Custom media domain (set R2_MEDIA_PUBLIC_BASE_URL / NEXT_PUBLIC_R2_MEDIA_BASE_URL)
      ...(process.env.NEXT_PUBLIC_R2_MEDIA_HOST
        ? [
            {
              protocol: 'https' as const,
              hostname: process.env.NEXT_PUBLIC_R2_MEDIA_HOST.replace(/^https?:\/\//, '').split('/')[0]!,
            },
          ]
        : []),
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // Webpack-only, kept as the fallback for `next build --webpack`. Turbopack (default since
  // Next 16, used by our scripts) tree-shakes the plugin-cloud-storage `utilities` barrel and needs
  // neither the client stub nor extensionAlias (checked 30.10: no resolveSignedURLKey/undici in
  // client chunks).
  webpack: (webpackConfig, { isServer, webpack }) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    if (!isServer) {
      // The Vercel Blob client upload handler (referenced from the admin
      // importMap) imports `getFileKey` from the plugin-cloud-storage
      // `utilities` barrel. That barrel also re-exports the server-only
      // `resolveSignedURLKey`, which pulls the full Payload server bundle
      // (-> undici -> `node:*` builtins) into the browser and breaks the
      // client build with UnhandledSchemeError. It never runs client-side, so
      // replace it with a no-op stub in the client bundle.
      webpackConfig.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /[\\/]resolveSignedURLKey(\.js)?$/,
          path.resolve(dirname, 'src/stubs/resolve-signed-url-key.client.js'),
        ),
      )
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
