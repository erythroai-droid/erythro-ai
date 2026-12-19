/**
 * «Price after brief»: an editor types `brief` in the Price field of a service offering or a
 * package, and every surface shows the localized label without a currency sign or a prefix.
 * A keyword instead of an empty field: an empty price falls back to the old static one
 * (`cmsPages.ts`), and the column is NOT NULL, so no migration is needed.
 */
export const PRICE_ON_REQUEST = 'brief'

const LABEL: Record<string, string> = {
  en: 'Price after brief',
  ru: 'Цена после брифа',
  he: 'מחיר לאחר אפיון',
}

export function isPriceOnRequest(price?: string | null): boolean {
  return (price ?? '').toString().trim().toLowerCase() === PRICE_ON_REQUEST
}

export function priceOnRequestLabel(locale: string): string {
  return LABEL[locale] || LABEL.en
}
