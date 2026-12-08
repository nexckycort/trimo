import { describe, expect, test } from 'bun:test'
import { progressOf, swipeExits, timeAtX } from './scrub'

describe('timeAtX', () => {
  test('maps a point on the bar to a time in the project', () => {
    expect(timeAtX(50, 200, 8_000_000)).toBe(2_000_000)
  })

  test('clamps a point outside the bar to its ends', () => {
    expect(timeAtX(-20, 200, 8_000_000)).toBe(0)
    expect(timeAtX(260, 200, 8_000_000)).toBe(8_000_000)
  })

  test('is the start before the bar has a width', () => {
    expect(timeAtX(50, 0, 8_000_000)).toBe(0)
  })
})

describe('progressOf', () => {
  test('is the share of the project already played', () => {
    expect(progressOf(2_000_000, 8_000_000)).toBe(0.25)
  })

  test('stays between 0 and 1', () => {
    expect(progressOf(9_000_000, 8_000_000)).toBe(1)
    expect(progressOf(-1, 8_000_000)).toBe(0)
    expect(progressOf(1_000_000, 0)).toBe(0)
  })
})

describe('swipeExits', () => {
  test('a long drag down exits', () => {
    expect(swipeExits(120, 0)).toBe(true)
  })

  test('a short fast flick down exits', () => {
    expect(swipeExits(30, 1_500)).toBe(true)
  })

  test('a short slow drag or a drag up stays', () => {
    expect(swipeExits(40, 200)).toBe(false)
    expect(swipeExits(-150, -2_000)).toBe(false)
  })
})
