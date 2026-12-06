/**
 * Click tracking for the free audit follow-up series: signed redirect link → `mail_clicks` row.
 * Token: `<submissionId>.<step>.<target>.<sig>` over PAYLOAD_SECRET (no expiry: old letters keep working).
 */
import { createHmac } from 'node:crypto'
import { timingSafeStringEqual } from '@/lib/agentAuth'

/** `wa` — «free review in WhatsApp» (the series conversion). */
export type MailClickTarget = 'wa'

const TARGETS: readonly MailClickTarget[] = ['wa']

function secret(): string {
  return process.env.PAYLOAD_SECRET?.trim() || ''
}

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!raw || raw === '[SENSITIVE]' || raw.startsWith('YOUR_')) {
    return 'https://erythro.ai'
  }
  return raw.replace(/\/+$/, '')
}

function sign(body: string): string {
  return createHmac('sha256', secret()).update(`mail-click:${body}`).digest('base64url')
}

export function signMailClickToken(
  submissionId: number | string,
  step: number,
  target: MailClickTarget,
): string {
  if (!secret()) throw new Error('[mail-click] PAYLOAD_SECRET is required')
  const body = `${submissionId}.${step}.${target}`
  return `${body}.${sign(body)}`
}

export function verifyMailClickToken(
  token: string | null | undefined,
): { submissionId: number; step: number; target: MailClickTarget } | null {
  const raw = token?.trim() || ''
  if (!raw || !secret()) return null
  const parts = raw.split('.')
  if (parts.length !== 4) return null
  const [id, step, target, sig] = parts as [string, string, string, string]
  if (!/^\d+$/.test(id) || !/^[1-5]$/.test(step)) return null
  if (!TARGETS.includes(target as MailClickTarget)) return null
  if (!timingSafeStringEqual(sign(`${id}.${step}.${target}`), sig)) return null
  return { submissionId: Number(id), step: Number(step), target: target as MailClickTarget }
}

export function buildMailClickUrl(
  submissionId: number | string,
  step: number,
  target: MailClickTarget,
): string {
  return `${resolveSiteUrl()}/api/mail/go?t=${encodeURIComponent(signMailClickToken(submissionId, step, target))}`
}

/**
 * Mail security scanners (Outlook Safe Links, corporate gateways) open links right after
 * delivery. Such hits are logged but must not stop the series or alert the team.
 */
export const MAIL_CLICK_MIN_AGE_SEC = 120

const SCANNER_UA =
  /bot|crawl|spider|preview|headless|scan|safelinks|proofpoint|mimecast|barracuda|python|curl|wget|java\/|go-http|okhttp|libwww/i

export function isLikelyScannerClick(input: {
  userAgent: string | null | undefined
  sentAtMs: number | null
  nowMs?: number
}): boolean {
  const ua = input.userAgent?.trim() || ''
  if (!ua || SCANNER_UA.test(ua)) return true
  if (input.sentAtMs != null) {
    const age = ((input.nowMs ?? Date.now()) - input.sentAtMs) / 1000
    if (age >= 0 && age < MAIL_CLICK_MIN_AGE_SEC) return true
  }
  return false
}
