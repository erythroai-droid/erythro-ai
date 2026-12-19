// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { stored, sendMail, afterTasks, leadRow } = vi.hoisted(() => ({
  stored: new Set<string>(),
  sendMail: vi.fn(),
  afterTasks: [] as Array<() => unknown>,
  leadRow: { current: null as Record<string, unknown> | null },
}))

/** Flatten a drizzle `sql` template into its static text and its parameters. */
function flatten(query: unknown): { text: string; params: unknown[] } {
  let text = ''
  const params: unknown[] = []
  for (const chunk of (query as { queryChunks: unknown[] }).queryChunks) {
    const value = (chunk as { value?: unknown } | null)?.value
    if (Array.isArray(value)) text += value.join('')
    else params.push(chunk)
  }
  return { text, params }
}

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({
  getPayload: async () => ({
    db: {
      drizzle: {
        execute: async (query: unknown) => {
          const { text, params } = flatten(query)
          if (text.includes('INSERT INTO "mail_unsubscribes"')) {
            const email = String(params[0])
            if (stored.has(email)) return { rows: [] }
            stored.add(email)
            return { rows: text.includes('RETURNING') ? [{ email }] : [] }
          }
          if (text.includes('select id, website')) return { rows: leadRow.current ? [leadRow.current] : [] }
          return { rows: [] }
        },
      },
    },
  }),
}))
vi.mock('nodemailer', () => {
  const createTransport = () => ({ sendMail })
  return { createTransport, default: { createTransport } }
})
vi.mock('@/lib/teamMailSentAppend', () => ({ appendTeamMailToSent: async () => {} }))
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    afterTasks.push(task)
  },
}))

import { POST } from '@/app/api/unsubscribe/route'
import { signMailUnsubscribeToken } from '@/lib/mailUnsubscribe'
import { buildUnsubscribeNotice } from '@/lib/unsubscribeNotice'

vi.stubEnv('PAYLOAD_SECRET', 'test-secret')
vi.stubEnv('TEAM_SMTP_PASS', 'test-pass')

function oneClick(token: string): NextRequest {
  return new NextRequest(`https://erythro.ai/api/unsubscribe?t=${encodeURIComponent(token)}&source=nurture`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'List-Unsubscribe=One-Click',
  })
}

async function runAfterTasks() {
  for (const task of afterTasks.splice(0)) await task()
}

const lead = {
  id: 286,
  website: 'https://example.com/',
  nurture_step: 2,
  lead_status: 'do_not_contact',
  final_letter_due_at: null,
}

describe('POST /api/unsubscribe → note to team@', () => {
  beforeEach(() => {
    stored.clear()
    afterTasks.length = 0
    sendMail.mockReset()
    sendMail.mockResolvedValue({})
    leadRow.current = lead
  })

  it('sends one note per address, also for parallel and repeated requests', async () => {
    const token = signMailUnsubscribeToken('client@example.com')
    const responses = await Promise.all([POST(oneClick(token)), POST(oneClick(token))])
    const repeated = await POST(oneClick(token))
    await runAfterTasks()

    expect([...responses, repeated].map((r) => r.status)).toEqual([200, 200, 200])
    expect((await repeated.json()).already).toBe(true)
    expect(sendMail).toHaveBeenCalledTimes(1)
    const mail = sendMail.mock.calls[0][0]
    expect(mail.to).toBe('team@erythro.ai')
    expect(mail.subject).toBe('🔕 Отписка AUD-286: example.com')
    expect(mail.text).toContain('client@example.com')
    expect(mail.text).toContain('Писем серии получил: 2.')
  })

  it('sends nothing for an invalid token', async () => {
    const res = await POST(oneClick('bad.token'))
    await runAfterTasks()
    expect(res.status).toBe(400)
    expect(sendMail).not.toHaveBeenCalled()
  })

  it('a mail failure does not break the opt-out', async () => {
    sendMail.mockRejectedValue(new Error('smtp down'))
    const res = await POST(oneClick(signMailUnsubscribeToken('client@example.com')))
    await expect(runAfterTasks()).resolves.toBeUndefined()
    expect(res.status).toBe(200)
    expect(stored.has('client@example.com')).toBe(true)
  })
})

describe('buildUnsubscribeNotice', () => {
  const base = { email: 'client@example.com', siteUrl: 'https://erythro.ai', adminRoute: '/admin' }

  it('warns about a WhatsApp gift that is still planned', () => {
    const due = '2026-12-25T07:51:00.000Z'
    const planned = buildUnsubscribeNotice({
      ...base,
      source: 'pro_offer',
      lead: { ...lead, lead_status: 'offer_sent', final_letter_due_at: due },
    })
    expect(planned.text).toContain('25 декабря')
    expect(planned.text).toContain('ссылка «Отписаться» в письме')
    expect(buildUnsubscribeNotice({ ...base, source: 'pro_offer', lead }).text).not.toContain('Внимание')
  })

  it('works without a lead and never echoes an unknown source', () => {
    const note = buildUnsubscribeNotice({ ...base, source: '<b>x</b>', lead: null })
    expect(note.subject).toBe('🔕 Отписка: client@example.com')
    expect(note.text).not.toContain('Админка')
    expect(note.html).not.toContain('<b>')
  })
})
