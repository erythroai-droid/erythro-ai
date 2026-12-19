import { describe, expect, it } from 'vitest'
import { LP_INTERNAL_COOKIE } from '@/lib/lpInternalDevice'
import { ownLeadReason } from '@/lib/ownLead'

const visitor = { has: () => false }
const ownDevice = { has: (name: string) => name === LP_INTERNAL_COOKIE }

describe('ownLeadReason (PIT-209)', () => {
  it('marks every submission from an own device', () => {
    expect(ownLeadReason(ownDevice, { email: 'client@example.com', website: 'https://example.com' })).toBe('own_device')
  })

  it.each(['order@erythro.ai', 'Erythro.AI@gmail.com', 'erythroai+test@gmail.com', 'web.mechanik@googlemail.com'])(
    'marks own mailbox %s',
    (email) => {
      expect(ownLeadReason(visitor, { email, website: 'https://example.com' })).toBe('own_email')
    },
  )

  it.each(['https://erythro.ai', 'https://www.erythro.ai/ru', 'erythro.ai', 'https://ai-audit-en.erythro.ai'])(
    'marks own website %s',
    (website) => {
      expect(ownLeadReason(visitor, { email: 'client@example.com', website })).toBe('own_website')
    },
  )

  it.each([
    { email: 'client@example.com', website: 'https://www.newhorizon.co.il' },
    { email: 'client@noterythro.ai', website: 'https://noterythro.ai' },
    { email: 'client@example.com', website: 'https://erythro.ai.example.com' },
    { email: 'webmechanik@example.com', website: 'https://example.com' },
    { email: '', website: undefined },
  ])('keeps real lead $email $website', (input) => {
    expect(ownLeadReason(visitor, input)).toBeNull()
  })
})
