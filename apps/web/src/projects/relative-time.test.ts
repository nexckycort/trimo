import { expect, test } from 'bun:test'
import { relativeTime } from './relative-time'

const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const now = Date.UTC(2026, 11, 5, 12)

test('a project edited seconds ago reads as now', () => {
  expect(relativeTime(now - 20_000, now, format)).toBe('now')
})

test('older edits use the largest whole unit', () => {
  expect(relativeTime(now - 5 * 60_000, now, format)).toBe('5 minutes ago')
  expect(relativeTime(now - 3 * 3_600_000, now, format)).toBe('3 hours ago')
  expect(relativeTime(now - 26 * 3_600_000, now, format)).toBe('yesterday')
  expect(relativeTime(now - 15 * 24 * 3_600_000, now, format)).toBe(
    '2 weeks ago'
  )
})

test('a clock behind the saved time never reads as the future', () => {
  expect(relativeTime(now + 60_000, now, format)).toBe('now')
})
