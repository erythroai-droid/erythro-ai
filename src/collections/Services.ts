import type { CollectionConfig } from 'payload'
import { locText, locTextarea, locRichText } from '../fields/localized'
import { pageFaqGroup } from '../fields/pageFaqFields'
import { seoFields } from '../fields/seo'
import { revalidateOnChange, revalidateOnDelete } from '../lib/revalidate'

export const Services: CollectionConfig = {
  slug: 'services',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'number', 'order'],
    group: 'Content',
  },
  hooks: { afterChange: [revalidateOnChange], afterDelete: [revalidateOnDelete] },
  fields: [
    locText('title', { required: true }),
    {
      name: 'slug',
      type: 'text',
      unique: true,
      admin: {
        description:
          'URL for the service page, e.g. "design-branding" → /services/design-branding. Also used by the home card “more” link.',
      },
    },
    {
      name: 'number',
      type: 'text',
      admin: { description: 'Display number, e.g. "01"' },
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description:
          'Card image/video. Recommended: 1600×1000 px (16:10), minimum 1200 px wide. Images are stored in original quality without upload compression. MP4/WebM videos autoplay muted.',
      },
    },
    {
      name: 'heroMedia',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description:
          'Wide header image/video for /services/[slug]. Recommended: 1920×150 px (matches contacts/portfolio header strip), minimum 1600×150 px. Images are stored in original quality without upload compression. Falls back to the card media.',
      },
    },
    {
      name: 'currency',
      type: 'select',
      required: true,
      defaultValue: 'USD',
      options: [
        { label: '$ USD', value: 'USD' },
        { label: '₪ ILS', value: 'ILS' },
        { label: '€ EUR', value: 'EUR' },
      ],
      admin: { description: 'Currency used for all packages and prices on this service page' },
    },
    {
      name: 'features',
      type: 'array',
      labels: { singular: 'Feature', plural: 'Features' },
      fields: [locText('feature', { required: true })],
    },
    locRichText('summary', {
      admin: { description: 'Short intro on the service detail page (rich text)' },
    }),
    locRichText('description', {
      admin: { description: 'Detailed description on the service page (rich text)' },
    }),
    {
      name: 'offerings',
      type: 'array',
      labels: { singular: 'Offering', plural: 'Packages & pricing' },
      fields: [
        locText('name', { required: true }),
        locTextarea('description'),
        {
          name: 'price',
          type: 'text',
          required: true,
          admin: {
            description:
              'e.g. "2 500". Type "brief" to show "Price after brief" instead of a number.',
          },
        },
        locText('pricePrefix', { admin: { description: 'e.g. "from" / "от"' } }),
      ],
    },
    pageFaqGroup(
      'Accordion at the bottom of this service page. Switch locale in the admin bar to edit translations.',
    ),
    ...seoFields(),
    {
      name: 'order',
      type: 'number',
      defaultValue: 0,
      admin: { description: 'Sort order (ascending)' },
    },
  ],
}
