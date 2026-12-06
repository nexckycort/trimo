import { expect, test } from 'bun:test'
import { planMedia } from './plan.ts'

test('derived files use the same IDs and names as mobile', () => {
  const range = { assetId: 'clip-42', inUs: 1_023, outUs: 2_034 }
  expect(planMedia(range, 'reverse')).toEqual({
    id: 'clip-42-1023-2034',
    name: 'clip-42-1023-2034.mp4',
    uri: 'media/clip-42-1023-2034.mp4',
    kind: 'video',
    durationUs: 1_011,
  })
  expect(planMedia(range, 'video').uri).toBe(
    'media/matte-clip-42-1023-2034.mp4'
  )
  expect(planMedia({ ...range, inUs: 0, outUs: 0 }, 'image').uri).toBe(
    'media/matte-clip-42-0-0.png'
  )
})

test('invalid source IDs and invalid or oversized cuts are rejected before starting a job', () => {
  expect(() =>
    planMedia({ assetId: '../clip', inUs: 0, outUs: 1 }, 'reverse')
  ).toThrow()
  expect(() =>
    planMedia({ assetId: 'clip', inUs: 2, outUs: 2 }, 'reverse')
  ).toThrow()
  expect(() =>
    planMedia({ assetId: 'clip', inUs: 0.2, outUs: 2 }, 'reverse')
  ).toThrow()
  expect(() =>
    planMedia({ assetId: 'clip', inUs: 0, outUs: 60_000_001 }, 'video')
  ).toThrow()
  expect(() =>
    planMedia({ assetId: 'clip', inUs: 0, outUs: 30_000_001 }, 'reverse')
  ).toThrow()
})
