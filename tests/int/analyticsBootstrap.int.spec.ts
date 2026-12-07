import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_JS } from '@/components/AnalyticsBootstrap'

type FakeWindow = {
  location: { hostname: string; search: string }
  dataLayer?: IArguments[]
  gtag?: (...args: unknown[]) => void
  fbq?: { queue: IArguments[] }
  __erythroLoadAnalyticsScripts?: () => void
}

/** Runs the inline head script against a fake production window. Returns it and the injected script URLs. */
function boot(search = '?utm_source=linkedin&gclid=x') {
  const srcs: string[] = []
  const win: FakeWindow = { location: { hostname: 'ai-audit-en.erythro.ai', search } }
  const doc = {
    cookie: '',
    createElement: () => ({ src: '' }),
    getElementsByTagName: () => [{ parentNode: { insertBefore: (el: { src: string }) => srcs.push(el.src) } }],
  }
  new Function('window', 'document', `with (window) { ${BOOTSTRAP_JS} }`)(win, doc)
  return { win, doc, srcs }
}

const events = (win: FakeWindow) => (win.dataLayer || []).map((a) => [...a]).filter((a) => a[0] === 'event')

describe('AnalyticsBootstrap: nothing goes to Google / Meta before Accept (PIT-197)', () => {
  let page: ReturnType<typeof boot>
  beforeEach(() => {
    page = boot()
  })

  it('loads no scripts on a paid landing visit', () => {
    expect(page.srcs).toEqual([])
    expect(page.win.fbq).toBeUndefined()
  })

  it('drops events with no choice and after Decline, keeps them after Accept', () => {
    page.win.gtag?.('event', 'before')
    page.doc.cookie = 'theme=dark; cookie_consent=declined'
    page.win.gtag?.('event', 'declined')
    expect(events(page.win)).toEqual([])

    page.doc.cookie = 'theme=dark; cookie_consent=accepted'
    page.win.gtag?.('event', 'after')
    expect(events(page.win)).toEqual([['event', 'after']])
  })

  it('loads Google and Meta once when asked', () => {
    page.win.__erythroLoadAnalyticsScripts?.()
    page.win.__erythroLoadAnalyticsScripts?.()
    expect(page.srcs).toEqual([
      'https://www.googletagmanager.com/gtag/js?id=AW-18453652197',
      'https://connect.facebook.net/en_US/fbevents.js',
    ])
    // A queued revoke would lock the Pixel for good.
    expect(page.win.fbq?.queue.map((a) => [...a])).toEqual([['init', '2395401914532727']])
  })
})
