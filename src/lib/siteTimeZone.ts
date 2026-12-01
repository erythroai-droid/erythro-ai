/**
 * Time zone for dates shown on the site (blog, legal «updated» lines).
 *
 * Pages are rendered on Vercel in UTC and hydrated in the reader's browser: without an explicit
 * `timeZone`, `Intl.DateTimeFormat` prints a different day on each side for times near midnight
 * and React throws #418 (PIT-188). The business and most readers are in Israel.
 */
export const SITE_TIME_ZONE = 'Asia/Jerusalem'
