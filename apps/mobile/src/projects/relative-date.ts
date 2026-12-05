import type { Strings } from '@trimo/i18n'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export const createRelativeDate = (
  strings: Strings['relativeDate'],
  locale: string
) => {
  const thisYear = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
  })
  const otherYear = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  return (timestamp: number, now: number) => {
    const elapsed = Math.max(0, now - timestamp)
    if (elapsed < MINUTE) return strings.justNow
    if (elapsed < HOUR) return strings.minutesAgo(Math.floor(elapsed / MINUTE))
    if (elapsed < DAY) return strings.hoursAgo(Math.floor(elapsed / HOUR))
    if (elapsed < 2 * DAY) return strings.yesterday
    if (elapsed < 7 * DAY) return strings.daysAgo(Math.floor(elapsed / DAY))
    const sameYear =
      new Date(timestamp).getFullYear() === new Date(now).getFullYear()
    return (sameYear ? thisYear : otherYear).format(timestamp)
  }
}
