import type { LocaleRouteParams } from '@/lib/routeLocale'
import { getRequestPrefs } from '@/lib/requestPrefs'
import type { SiteLocale } from '@/lib/sitePrefs'

/**
 * Language of the payment return pages (`/order/success`, `/order/cancel`).
 * `/ru|he/order/…` (LOCALE_ROUTES, plan §4 «Фаза 6»): the URL language — `/api/payment/create`
 * sends the buyer back to the checkout's language. EN URL: the locale cookie, as before.
 */
export async function returnPageLocale(params: LocaleRouteParams): Promise<SiteLocale> {
  const { locale } = await params
  if (locale === 'ru' || locale === 'he') return locale
  return (await getRequestPrefs()).initialLocale
}
