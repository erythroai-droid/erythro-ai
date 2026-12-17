/**
 * Gift ad banners for the last nurture letter (3; was 5 until 2026-12-17). Made by hand and uploaded to R2:
 *   bucket R2_BUCKET (default erythro-audit-reports) → nurture-banners/{orderId}/
 * One image per format; the format is part of the file name: `16x9.jpg`, `1x1.png`, `9x16.webp`
 * (also `16-9`, `16_9`, `16:9`, `16×9`). Letter 5 is sent only when all three are there.
 */
import { getR2Config, getR2Endpoint, getR2Object } from '@/lib/r2'

export const NURTURE_BANNER_PREFIX = 'nurture-banners'
export const NURTURE_BANNER_FORMATS = ['16x9', '1x1', '9x16'] as const
export type NurtureBannerFormat = (typeof NURTURE_BANNER_FORMATS)[number]

export type NurtureBanner = {
  format: NurtureBannerFormat
  filename: string
  content: Buffer
  contentType: string
}

export type NurtureBannersLookup =
  | { status: 'ready'; banners: NurtureBanner[] }
  | { status: 'missing'; missing: NurtureBannerFormat[] }
  | { status: 'unavailable'; reason: string }

const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
}

export function nurtureBannerFolder(orderId: string): string {
  return `${NURTURE_BANNER_PREFIX}/${orderId}/`
}

export function nurtureBannerBucket(): string | null {
  return getR2Config()?.bucket ?? null
}

function extOf(key: string): string {
  const name = key.split('/').pop() || ''
  const dot = name.lastIndexOf('.')
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : ''
}

/** `banner_16-9.JPG` → `16x9`; null when the name carries none of the three formats. */
function formatOf(key: string): NurtureBannerFormat | null {
  const name = (key.split('/').pop() || '').toLowerCase().replace(/(\d+)\s*[x×_:\-]\s*(\d+)/g, '$1x$2')
  for (const format of NURTURE_BANNER_FORMATS) {
    if (new RegExp(`(^|[^0-9])${format}([^0-9]|$)`).test(name)) return format
  }
  return null
}

async function listKeys(prefix: string): Promise<string[]> {
  const config = getR2Config()
  if (!config) throw new Error('R2 is not configured')
  const { S3Client, ListObjectsV2Command } = await import('@aws-sdk/client-s3')
  const client = new S3Client({
    region: 'auto',
    endpoint: getR2Endpoint(config.accountId),
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  })
  const res = await client.send(
    new ListObjectsV2Command({ Bucket: config.bucket, Prefix: prefix, MaxKeys: 100 }),
  )
  return (res.Contents ?? [])
    .filter((o) => (o.Size ?? 0) > 0)
    .map((o) => o.Key || '')
    .filter(Boolean)
}

/** Finds all three formats for the order and downloads them as attachments. */
export async function findNurtureBanners(orderId: string): Promise<NurtureBannersLookup> {
  let keys: string[]
  try {
    keys = await listKeys(nurtureBannerFolder(orderId))
  } catch (err) {
    return { status: 'unavailable', reason: err instanceof Error ? err.message.slice(0, 200) : String(err) }
  }

  const byFormat = new Map<NurtureBannerFormat, string>()
  for (const key of keys.sort()) {
    if (!IMAGE_TYPES[extOf(key)]) continue
    const format = formatOf(key)
    if (format && !byFormat.has(format)) byFormat.set(format, key)
  }
  const missing = NURTURE_BANNER_FORMATS.filter((f) => !byFormat.has(f))
  if (missing.length) return { status: 'missing', missing }

  const banners: NurtureBanner[] = []
  for (const format of NURTURE_BANNER_FORMATS) {
    const key = byFormat.get(format)!
    const obj = await getR2Object(key)
    if (!obj || obj.body.length === 0) {
      return { status: 'unavailable', reason: `could not read ${key}` }
    }
    const ext = extOf(key)
    banners.push({
      format,
      filename: `erythro-banner-${format}.${ext === 'jpeg' ? 'jpg' : ext}`,
      content: obj.body,
      contentType: IMAGE_TYPES[ext],
    })
  }
  return { status: 'ready', banners }
}
