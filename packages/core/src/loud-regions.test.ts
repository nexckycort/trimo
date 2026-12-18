import { expect, test } from 'bun:test'
import { createLoudRegions } from './loud-regions.ts'

test('ranks the loudest window starting in each second, including the partial tail', () => {
  const regions = createLoudRegions(1000)
  regions.add(-22, 400)
  regions.add(-17, 1300)
  regions.add(-20, 1400)
  regions.add(-20, 1500)
  regions.add(-12, 2500)
  expect(regions.finish()).toEqual([
    { startUs: 2_000_000, loudestAtUs: 2_100_000, momentaryLufs: -12 },
    { startUs: 0, loudestAtUs: 900_000, momentaryLufs: -17 },
    { startUs: 1_000_000, loudestAtUs: 1_000_000, momentaryLufs: -20 },
  ])
})

test('breaks ties by section start before applying the limit', () => {
  const regions = createLoudRegions(1000, 2)
  regions.add(-20, 100)
  regions.add(-20, 1400)
  regions.add(-10, 2400)
  expect(regions.finish().map((region) => region.loudestAtUs)).toEqual([
    2_000_000, 0,
  ])
})

test('silence has no loud regions', () => {
  expect(createLoudRegions(48_000).finish()).toEqual([])
})
