import { after, NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import {
  resolveNotifyRecipients,
  sendClientAcknowledgement,
  sendContactNotification,
  type SiteEmailSettings,
} from '@/lib/contactNotification'
import {
  consumeContactRateLimit,
  getRequestIp,
  type RateLimitResult,
} from '@/lib/contactRateLimit'
import { isContactHoneypotTriggered } from '@/lib/contactHoneypot'
import { guardContactSubmission } from '@/lib/contactSubmissionGuard'
import { recordMailUnsubscribe } from '@/lib/mailUnsubscribe'
import { triggerAuditAgent } from '@/lib/auditAgentTrigger'
import { checkFreeAuditCooldown, isAuditIntakeLimitsDisabled } from '@/lib/auditRateLimit'
import {
  AUDIT_LP_TURNSTILE_ENABLED,
  auditLeadChannelFromHost,
  isAuditLpHost,
  leakLpLocaleFromHost,
} from '@/lib/auditLp'
import { buildAuditReportPath } from '@/lib/auditReport'
import { formatSubmissionTicketId } from '@/lib/submissionTicket'
import {
  readTurnstileToken,
  turnstileActionFromBody,
  verifyTurnstileToken,
} from '@/lib/turnstile'
import { requestHost } from '@/lib/vercelHost'
import {
  cookieBannerChoice,
  isMetaCapiConfigured,
  metaLeadEventFromRequest,
  sendMetaLeadEvent,
} from '@/lib/metaCapi'
import { metaLeadContentName } from '@/lib/metaLead'
import { ownLeadReason } from '@/lib/ownLead'

export const runtime = 'nodejs'
export const maxDuration = 30

/**
 * Isolated contact intake:
 * rate-limit → honeypot → Turnstile siteverify → sanitize/validate
 * → Payload CMS → SMTP staff notify → SMTP client ack → (audit) trigger VPS worker /api/run-audit.
 * Frontend must POST JSON here only (no direct CMS writes from the browser).
 */
export async function POST(request: NextRequest) {
  const ip = getRequestIp(request)
  const skipIntakeLimits = isAuditIntakeLimitsDisabled()
  let limited: RateLimitResult | undefined
  if (!skipIntakeLimits) {
    limited = consumeContactRateLimit(`contact:${ip}`)
    if (!limited.ok) {
      return NextResponse.json(
        { message: 'Too many requests. Please try again later.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(limited.retryAfterSec),
            'X-RateLimit-Limit': String(limited.limit),
            'X-RateLimit-Remaining': '0',
          },
        },
      )
    }
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 })
  }

  if (isContactHoneypotTriggered(body)) {
    // Silent accept — do not persist, notify, or reveal the trap to bots.
    console.warn('[api/contact] honeypot drop')
    return NextResponse.json({ ok: true })
  }

  // Ads LP hosts: optional Turnstile skip (`AUDIT_LP_TURNSTILE_ENABLED`).
  // Same-origin POST from audit-*.erythro.ai → Host is the LP subdomain.
  const requestFromAuditLp = isAuditLpHost(requestHost(request.headers))
  const skipTurnstile = requestFromAuditLp && !AUDIT_LP_TURNSTILE_ENABLED
  if (!skipTurnstile) {
    const turnstile = await verifyTurnstileToken({
      token: readTurnstileToken(body),
      action: turnstileActionFromBody(body),
      remoteip: ip === 'unknown' ? undefined : ip,
    })
    if (!turnstile.ok) {
      return NextResponse.json({ message: turnstile.message }, { status: turnstile.status })
    }
  }

  const guarded = guardContactSubmission(body)
  if (!guarded.ok) {
    return NextResponse.json({ message: guarded.message }, { status: guarded.status })
  }

  const {
    name,
    email,
    phone,
    message,
    locale,
    source,
    website,
    auditLanguage,
    planSlug,
    planTotal,
    auditStatus,
    calcRevenue,
    calcClients,
    mailOptOut,
    mailNoticeVersion,
    attribution,
  } = guarded.data

  try {
    const payload = await getPayload({ config })

    // Free audit rate limit: 1 domain per user per 7 days
    if (!skipIntakeLimits && source === 'audit' && (!planSlug || planSlug === 'audit-free')) {
      const cooldown = await checkFreeAuditCooldown(payload, {
        website: website || '',
        email: email || '',
        ip,
        locale: locale || auditLanguage,
      })

      if (!cooldown.allowed) {
        return NextResponse.json(
          {
            ok: false,
            message: cooldown.message,
            reason: cooldown.reason,
            retryAfterSec: cooldown.retryAfterSec,
            retryAfterLabel: cooldown.retryAfterLabel,
          },
          {
            status: 429,
            headers: {
              'Retry-After': String(cooldown.retryAfterSec),
              'X-RateLimit-Limit': '1',
              'X-RateLimit-Remaining': '0',
            },
          },
        )
      }
    }

    const host = requestHost(request.headers)
    const leadChannel = source === 'audit' ? auditLeadChannelFromHost(host) : null
    const isLeakCalc = leadChannel === 'leak_calc'
    // ai-audit-{locale}.erythro.ai: same channel as the calculator, but the worker links the client to this landing.
    const fromAiAuditLp = source === 'audit' && leakLpLocaleFromHost(host) != null

    const created = await payload.create({
      collection: 'contact-submissions',
      data: {
        name,
        email,
        phone,
        message,
        locale,
        source,
        ip,
        ...attribution,
        ...(website ? { website } : {}),
        ...(auditLanguage ? { auditLanguage } : {}),
        ...(planSlug ? { planSlug } : {}),
        ...(planTotal ? { planTotal } : {}),
        ...(source === 'audit'
          ? {
              auditStatus: auditStatus || 'new',
              leadChannel: leadChannel ?? 'organic',
              // Leak LP: free check only — no Pro/Diagnostic upsell emails (WhatsApp follow-up).
              proOfferStatus: isLeakCalc ? 'skipped' : 'none',
              // Opt-out checkbox of the free audit form (consent record for the follow-up series).
              ...(typeof mailOptOut === 'boolean' ? { mailOptOut } : {}),
              ...(mailNoticeVersion ? { mailNoticeVersion } : {}),
              ...(isLeakCalc && (calcRevenue != null || calcClients != null || fromAiAuditLp)
                ? {
                    auditSummary: {
                      ...(calcRevenue != null ? { calcRevenue } : {}),
                      ...(calcClients != null ? { calcClients } : {}),
                      ...(fromAiAuditLp ? { lp: 'ai-audit' } : {}),
                    },
                  }
                : {}),
            }
          : {}),
      },
    })

    // Own test submission: no Meta `Lead` from the server, and the browser is told to skip its own (PIT-209).
    const ownLead = ownLeadReason(request.cookies, { email, website })
    if (ownLead) {
      console.info('[api/contact] Meta Lead skipped: own test submission id=', created.id, 'reason=', ownLead)
    } else if (!isMetaCapiConfigured()) {
      console.warn('[api/contact] Meta CAPI Lead skipped: META_CAPI_ACCESS_TOKEN not set id=', created.id)
    } else {
      // Sent whatever the cookie banner choice (owner decision 2026-12-14, PIT-202): Meta ads optimise
      // on Lead, and most ad visitors never press Accept. The browser Pixel `Lead` still waits for
      // Accept; the shared event_id (submission id) deduplicates the two when both arrive.
      const consent = cookieBannerChoice(request)
      const metaLead = metaLeadEventFromRequest(request, {
        eventId: String(created.id),
        contentName: metaLeadContentName({ source, planSlug, leadChannel }),
        email,
        phone,
        ip,
      })
      after(async () => {
        const sent = await sendMetaLeadEvent(metaLead)
        if (!sent.ok) {
          console.error('[api/contact] Meta CAPI Lead failed:', sent.reason, 'id=', created.id)
          return
        }
        console.info(
          '[api/contact] Meta CAPI Lead sent id=',
          created.id,
          'content_name=',
          metaLead.contentName,
          'events_received=',
          sent.eventsReceived,
          'fbtrace_id=',
          sent.fbtraceId,
          'test_event_code=',
          sent.testEventCode ?? 'none',
          'fbp=',
          Boolean(metaLead.fbp),
          'fbc=',
          Boolean(metaLead.fbc),
          'consent=',
          consent,
        )
      })
    }

    if (source === 'audit' && mailOptOut === true && email) {
      try {
        const optOut = await recordMailUnsubscribe({ email, source: 'audit_form' })
        if (!optOut.already) {
          after(async () => {
            const { notifyTeamUnsubscribed } = await import('@/lib/unsubscribeNotice')
            await notifyTeamUnsubscribed({ email, source: 'audit_form' })
          })
        }
      } catch (err) {
        console.error('[api/contact] opt-out record failed id=', created.id, err instanceof Error ? err.message : err)
      }
    }

    const settings = (await payload.findGlobal({
      slug: 'site-settings',
      depth: 0,
      overrideAccess: true,
    })) as SiteEmailSettings

    const notifyTo = resolveNotifyRecipients(settings, source)
    const ticketId = formatSubmissionTicketId(source, created.id)
    const mailed = await sendContactNotification(notifyTo, {
      name,
      email,
      phone,
      message,
      locale,
      source,
      website,
      auditLanguage,
      planSlug,
      planTotal,
      submissionId: created.id,
      ...(leadChannel ? { leadChannel } : {}),
    })
    if (!mailed.sent) {
      console.error('[api/contact] saved submission but email was not sent:', mailed.reason)
    }

    const acked = await sendClientAcknowledgement({
      name,
      email,
      locale,
      source,
      submissionId: created.id,
    })
    if (!acked.sent) {
      console.error('[api/contact] saved submission but client acknowledgement was not sent:', acked.reason)
    }

    let auditQueued: boolean | undefined
    if (source === 'audit' && website) {
      const triggerInput = {
        submissionId: created.id,
        targetUrl: website,
        locale: auditLanguage || locale || undefined,
        planSlug: planSlug || undefined,
        clientEmail: email || undefined,
        clientName: name || undefined,
      }
      const triggered = await triggerAuditAgent(triggerInput, { attempts: 1 })
      auditQueued = triggered.ok
      if (!triggered.ok) {
        console.error('[api/contact] audit worker not queued:', triggered.reason)
        after(async () => {
          const retry = await triggerAuditAgent(triggerInput, { attempts: 2 })
          if (retry.ok) {
            console.info('[api/contact] background audit requeue ok id=', created.id)
            return
          }
          console.error(
            '[api/contact] background audit requeue failed:',
            retry.reason,
            'id=',
            created.id,
          )
        })
      }
    }

    const reportAccessToken =
      source === 'audit' &&
      typeof (created as { reportAccessToken?: unknown }).reportAccessToken === 'string'
        ? (created as { reportAccessToken: string }).reportAccessToken.trim()
        : ''
    const reportPath =
      source === 'audit' && reportAccessToken
        ? buildAuditReportPath(created.id, reportAccessToken, locale || auditLanguage || null)
        : null

    return NextResponse.json(
      {
        ok: true,
        submissionId: created.id,
        ...(ticketId ? { ticketId } : {}),
        ...(ownLead ? { ownLead: true } : {}),
        ...(source === 'audit'
          ? {
              orderId: ticketId || `AUD-${created.id}`,
              auditQueued: Boolean(auditQueued),
              ...(reportAccessToken ? { reportAccessToken } : {}),
              ...(reportPath ? { reportPath } : {}),
            }
          : {}),
      },
      {
        headers: limited
          ? {
              'X-RateLimit-Limit': String(limited.limit),
              'X-RateLimit-Remaining': String(limited.remaining),
            }
          : undefined,
      },
    )
  } catch (err) {
    console.error('[api/contact] Failed to save submission:', err)
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
