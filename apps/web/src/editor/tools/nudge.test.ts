import { describe, expect, test } from 'bun:test'
import { nudgedValue } from './nudge'

const SIGNED = { nudge: 0.01, min: -1, max: 1 }

describe('nudgedValue', () => {
  test('steps one point toward the side that was clicked', () => {
    expect(nudgedValue({ ...SIGNED, value: 0.05, offset: 40 })).toBe(0.06)
    expect(nudgedValue({ ...SIGNED, value: 0.05, offset: -40 })).toBe(0.04)
  })

  test('lands on a whole point from a value between points', () => {
    expect(nudgedValue({ ...SIGNED, value: 0.054, offset: 10 })).toBe(0.06)
  })

  test('stays inside the range', () => {
    expect(nudgedValue({ ...SIGNED, value: 1, offset: 10 })).toBe(1)
    expect(nudgedValue({ ...SIGNED, value: -1, offset: -10 })).toBe(-1)
  })

  test('steps whole degrees', () => {
    expect(
      nudgedValue({ value: 12, offset: -3, nudge: 1, min: -180, max: 180 })
    ).toBe(11)
  })
})
