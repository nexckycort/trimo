import { describe, expect, test } from 'bun:test'
import {
  accessibilityStep,
  nudgedValue,
  ratioOf,
  snapToDetent,
  steppedValue,
  valueAtX,
} from './slider-math'

const UNIT = { min: 0, max: 1, step: 0.01 }
const CENTERED = { min: -100, max: 100, step: 1 }

describe('steppedValue', () => {
  test('rounds to the nearest step without float noise', () => {
    expect(steppedValue(0.123_4, UNIT)).toBe(0.12)
    expect(steppedValue(0.7, { min: 0, max: 1, step: 0.1 })).toBe(0.7)
    expect(steppedValue(0.29, { min: 0, max: 1, step: 0.1 })).toBe(0.3)
  })

  test('counts steps from the minimum', () => {
    expect(steppedValue(7, { min: 1, max: 11, step: 2 })).toBe(7)
    expect(steppedValue(7.9, { min: 1, max: 11, step: 2 })).toBe(7)
  })

  test('clamps to the range', () => {
    expect(steppedValue(-3, UNIT)).toBe(0)
    expect(steppedValue(140, CENTERED)).toBe(100)
  })

  test('leaves the value continuous with a zero step', () => {
    expect(steppedValue(0.123_4, { min: 0, max: 1, step: 0 })).toBe(0.123_4)
  })
})

describe('valueAtX', () => {
  test('maps the touch position along the track to a stepped value', () => {
    expect(valueAtX(150, 300, UNIT)).toBe(0.5)
    expect(valueAtX(0, 300, CENTERED)).toBe(-100)
    expect(valueAtX(225, 300, CENTERED)).toBe(50)
  })

  test('clamps touches outside the track', () => {
    expect(valueAtX(-20, 300, UNIT)).toBe(0)
    expect(valueAtX(400, 300, UNIT)).toBe(1)
  })

  test('returns the minimum before the track is measured', () => {
    expect(valueAtX(120, 0, CENTERED)).toBe(-100)
  })
})

describe('ratioOf', () => {
  test('is the fraction of the range covered by the value', () => {
    expect(ratioOf(0, CENTERED)).toBe(0.5)
    expect(ratioOf(0.25, UNIT)).toBe(0.25)
    expect(ratioOf(2, UNIT)).toBe(1)
  })
})

describe('snapToDetent', () => {
  test('pulls values close to the detent onto it', () => {
    expect(snapToDetent(3, 0, CENTERED)).toBe(0)
    expect(snapToDetent(-4, 0, CENTERED)).toBe(0)
    expect(snapToDetent(6, 0, CENTERED)).toBe(6)
  })

  test('does nothing without a detent', () => {
    expect(snapToDetent(3, undefined, CENTERED)).toBe(3)
  })
})

describe('accessibilityStep', () => {
  test('moves at least a twentieth of the range per swipe', () => {
    expect(accessibilityStep(UNIT)).toBe(0.05)
    expect(accessibilityStep({ min: 0, max: 10, step: 1 })).toBe(1)
  })
})

describe('nudgedValue', () => {
  const SIGNED = { min: -1, max: 1, step: 0.01 }

  test('steps one point toward the side that was tapped', () => {
    expect(nudgedValue(0.05, 180, 200, 0.01, SIGNED, 12)).toBe(0.06)
    expect(nudgedValue(0.05, 20, 200, 0.01, SIGNED, 12)).toBe(0.04)
  })

  test('ignores a tap on the thumb', () => {
    expect(nudgedValue(0, 105, 200, 0.01, SIGNED, 12)).toBe(0)
  })

  test('stops at the ends of the range', () => {
    expect(nudgedValue(0.97, 210, 200, 0.05, SIGNED, 12)).toBe(1)
    expect(nudgedValue(1, 0, 200, 0.01, SIGNED, 12)).toBe(0.99)
    expect(nudgedValue(-1, 0, 200, 0.01, SIGNED, 12)).toBe(-1)
  })
})
