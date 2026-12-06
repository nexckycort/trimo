import { expect, test } from 'bun:test'
import { compressPlan } from '@trimo/core'
import { savedPercent, sizeRange } from './size'

test('small clips retain a usable target size range', () => {
  expect(sizeRange(46_878)).toEqual({ min: 1, max: 2, initial: 1 })
  expect(sizeRange(13_200_000)).toEqual({ min: 1, max: 14, initial: 4 })
})

test('the email plan budgets audio and container overhead within 25 MB', () => {
  const plan = compressPlan(
    { width: 1080, height: 1920, durationUs: 45_000_000, bytes: 60_000_000 },
    { preset: 'email', megabytes: 1, hevc: false, maxFrameRate: 30 }
  )
  expect(plan.estimatedBytes).toBeLessThan(25_000_000)
  expect(plan.fitsTarget).toBe(true)
  expect(savedPercent(60_000_000, plan.estimatedBytes)).toBe(60)
  expect(savedPercent(10_000, 20_000)).toBe(0)
})
