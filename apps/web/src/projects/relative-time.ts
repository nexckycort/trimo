const UNITS = [
  { unit: 'year', ms: 365 * 24 * 3_600_000 },
  { unit: 'month', ms: 30 * 24 * 3_600_000 },
  { unit: 'week', ms: 7 * 24 * 3_600_000 },
  { unit: 'day', ms: 24 * 3_600_000 },
  { unit: 'hour', ms: 3_600_000 },
  { unit: 'minute', ms: 60_000 },
] as const

export const relativeTime = (
  timestamp: number,
  now: number,
  format: Intl.RelativeTimeFormat
) => {
  const elapsed = Math.max(0, now - timestamp)
  const match = UNITS.find((entry) => elapsed >= entry.ms)
  if (!match) return format.format(0, 'second')
  return format.format(-Math.floor(elapsed / match.ms), match.unit)
}
