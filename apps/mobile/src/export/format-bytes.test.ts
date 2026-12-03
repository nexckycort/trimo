import { describe, expect, test } from 'bun:test'
import { formatBytes } from './format-bytes'

describe('formatBytes', () => {
  test('small sizes show one decimal', () => {
    expect(formatBytes(2_450_000)).toBe('2.5 MB')
  })

  test('larger sizes round to whole units', () => {
    expect(formatBytes(245_000_000)).toBe('245 MB')
  })

  test('gigabytes', () => {
    expect(formatBytes(1_200_000_000)).toBe('1.2 GB')
  })

  test('tiny sizes stay in kilobytes', () => {
    expect(formatBytes(0)).toBe('0.0 KB')
    expect(formatBytes(800)).toBe('0.8 KB')
  })
})
