import { describe, expect, test } from 'bun:test'
import { formatRecordingTime, formatSpeed } from './recorder-math'

describe('formatRecordingTime', () => {
  test('shows minutes and seconds', () => {
    expect(formatRecordingTime(7.9)).toBe('00:07')
    expect(formatRecordingTime(125)).toBe('02:05')
  })

  test('adds hours after an hour', () => {
    expect(formatRecordingTime(3723)).toBe('1:02:03')
  })

  test('never goes below zero', () => {
    expect(formatRecordingTime(-1)).toBe('00:00')
  })
})

test('formatSpeed shows one decimal and a multiplier', () => {
  expect(formatSpeed(1.25)).toBe('1.3×')
})
