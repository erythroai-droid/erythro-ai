import type { GlobalConfig } from 'payload'
import { locText, locTextarea } from '../fields/localized'
import { ctaHrefField } from '../fields/ctaHref'
import { revalidateGlobal } from '../lib/revalidate'

export const CaseStudies: GlobalConfig = {
  slug: 'case-studies',
  label: 'Case Studies Section',
  admin: { group: 'Sections' },
  hooks: { afterChange: [revalidateGlobal] },
  fields: [
    locText('preTitle'),
    locText('subtitle'),
    locText('cardTitle'),
    locText('cardCategory'),
    locTextarea('cardDescription'),
    locText('cardCTA'),
    ctaHrefField('cardCtaHref', {
      defaultValue: '/portfolio',
      admin: { description: 'Optional link for the card CTA label (if shown).' },
    }),
    locText('viewAllProjects', {
      admin: {
        description:
          'Legacy/seed copy for “view all”. Homepage uses compact “All projects / Все проекты / כל הפרויקטים” in code (arrows added in UI): beside the heading on the subtitle line from 768px, under the video slider on mobile.',
      },
    }),
    ctaHrefField('viewAllHref', {
      defaultValue: '/portfolio',
      admin: { description: 'Banner + “View all projects” link. Default /portfolio.' },
    }),
    {
      name: 'banners',
      type: 'array',
      labels: { singular: 'Banner', plural: 'Video banners' },
      admin: {
        description:
          'Rotating 1920×1080 (16:9) video banners on the homepage “Our works” block. Optional lighter mobile file per slide; the site loads only the active slide.',
        initCollapsed: false,
      },
      fields: [
        {
          name: 'video',
          type: 'upload',
          relationTo: 'media',
          required: true,
          admin: {
            description:
              'Desktop banner — 1920×1080 (16:9), short MP4/WebM. Audio track optional; site starts muted with an unmute control.',
          },
        },
        {
          name: 'videoMobile',
          type: 'upload',
          relationTo: 'media',
          admin: {
            description:
              'Mobile banner — 1080×1080 (1:1), short MP4/WebM (lighter than desktop). Audio optional; empty → hidden on mobile.',
          },
        },
      ],
    },
  ],
}
