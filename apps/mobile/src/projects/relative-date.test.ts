import { describe, expect, test } from 'bun:test'
import { en, es } from '@trimo/i18n'
import { createRelativeDate } from './relative-date'

const now = new Date(2026, 5, 15, 12, 0).getTime()
const minutes = (count: number) => now - count * 60_000

describe('relativeDate in English', () => {
  const relativeDate = createRelativeDate(en.editedDate, 'en-US')

  test('says just now for the last minute', () => {
    expect(relativeDate(now - 30_000, now)).toBe('Edited just now')
  })

  test('counts minutes and hours on the same day', () => {
    expect(relativeDate(minutes(5), now)).toBe('Edited 5 min ago')
    expect(relativeDate(minutes(180), now)).toBe('Edited 3 h ago')
  })

  test('says yesterday between one and two days ago', () => {
    expect(relativeDate(minutes(30 * 60), now)).toBe('Edited yesterday')
  })

  test('counts days within the last week', () => {
    expect(relativeDate(minutes(4 * 24 * 60), now)).toBe('Edited 4 days ago')
  })

  test('shows the date after a week, with the year only when it differs', () => {
    expect(relativeDate(new Date(2026, 0, 3).getTime(), now)).toBe('Jan 3')
    expect(relativeDate(new Date(2025, 11, 24).getTime(), now)).toBe(
      'Dec 24, 2025'
    )
  })

  test('treats a timestamp from the future as just now', () => {
    expect(relativeDate(now + 60_000, now)).toBe('Edited just now')
  })
})

describe('relativeDate in Spanish', () => {
  const relativeDate = createRelativeDate(es.editedDate, 'es-419')

  test('puts the amount after hace', () => {
    expect(relativeDate(minutes(5), now)).toBe('Editado hace 5 min')
    expect(relativeDate(minutes(4 * 24 * 60), now)).toBe('Editado hace 4 días')
  })

  test('formats older dates in Spanish', () => {
    expect(relativeDate(new Date(2026, 0, 3).getTime(), now)).toBe('3 ene')
  })
})
