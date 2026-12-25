import { describe, expect, test } from 'bun:test'
import { isBuildingProxies, proxyPercent } from './proxy-progress.ts'

const short = { id: 'short', durationUs: 1_000_000 }
const long = { id: 'long', durationUs: 3_000_000 }

describe('proxyPercent', () => {
  test('weighs each video by its duration', () => {
    expect(proxyPercent([short, long], { short: 1, long: 0 })).toBe(25)
    expect(proxyPercent([short, long], { short: 1, long: 0.5 })).toBe(62)
  })

  test('leaves out assets without a proxy job and other projects', () => {
    expect(proxyPercent([short, long], { long: 0.5, other: 0 })).toBe(50)
  })

  test('is complete when nothing is left to build', () => {
    expect(proxyPercent([short], {})).toBe(100)
  })
})

describe('isBuildingProxies', () => {
  test('is true until every proxy of the project is done', () => {
    expect(isBuildingProxies([short, long], { short: 1, long: 0.9 })).toBe(true)
    expect(isBuildingProxies([short, long], { short: 1, long: 1 })).toBe(false)
    expect(isBuildingProxies([short], { other: 0 })).toBe(false)
  })

  test('ignores the skipped ones but not a video added later', () => {
    expect(isBuildingProxies([short], { short: 0 }, ['short'])).toBe(false)
    expect(
      isBuildingProxies([short, long], { short: 0, long: 0 }, ['short'])
    ).toBe(true)
  })
})
