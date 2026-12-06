import type { CollectionConfig } from 'payload'

/**
 * First-party funnel log of the AI-audit landing (ai-audit-{en,ru,he}.erythro.ai).
 *
 * Written by `POST /api/lp-event` (sendBeacon from `src/lib/lpFunnelLog.ts`) whether or not the cookie
 * banner was accepted: no cookies, no localStorage, no IP. `visit` is a random code that lives only in the
 * page's memory — one page load, not a person. Retention: 12 months (privacy policy §4).
 *
 * Why it exists: GA4, Vercel Web Analytics and the LinkedIn Insight Tag start only after cookie consent,
 * so a paid click that never presses Accept left no trace at all (LinkedIn launch, 2026-12-06).
 */
export const LpEvents: CollectionConfig = {
  slug: 'lp-events',
  labels: { singular: 'Landing event', plural: 'Landing events' },
  admin: {
    group: 'Analytics',
    useAsTitle: 'event',
    defaultColumns: ['event', 'utmCampaign', 'utmContent', 'visit', 'host', 'createdAt'],
    listSearchableFields: ['visit', 'utmCampaign', 'event'],
    description:
      'AI-audit landing funnel without cookies: one row per step. Same visit code = one page load. Filter by UTM campaign to see where ad clicks went.',
  },
  access: {
    create: () => false,
    read: ({ req }) => Boolean(req.user),
    update: () => false,
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'event', type: 'text', required: true, index: true, admin: { readOnly: true } },
    { name: 'visit', type: 'text', required: true, index: true, admin: { readOnly: true } },
    { name: 'host', type: 'text', admin: { readOnly: true } },
    { name: 'path', type: 'text', admin: { readOnly: true } },
    { name: 'utmSource', type: 'text', admin: { readOnly: true } },
    { name: 'utmMedium', type: 'text', admin: { readOnly: true } },
    { name: 'utmCampaign', type: 'text', index: true, admin: { readOnly: true } },
    { name: 'utmContent', type: 'text', admin: { readOnly: true } },
    { name: 'utmTerm', type: 'text', admin: { readOnly: true } },
    {
      name: 'referrer',
      type: 'text',
      admin: { readOnly: true, description: 'Referrer host only (no path or query)' },
    },
    { name: 'country', type: 'text', admin: { readOnly: true } },
    { name: 'device', type: 'text', admin: { readOnly: true } },
    {
      name: 'data',
      type: 'json',
      admin: { readOnly: true, description: 'Event details: step, placement, cta, video, seconds on page, scroll %' },
    },
  ],
}
