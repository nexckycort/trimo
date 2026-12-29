import { expect, test } from 'bun:test'
import { createProject, insertClips, layoutClips } from '@trimo/core'
import {
  detailRanges,
  detailStepUs,
  loadDetailImages,
} from './thumbnail-detail'

const clipsOf = (...assets: [id: string, durationUs: number][]) =>
  layoutClips(
    insertClips(
      createProject({ id: 'p', name: 'p', now: 0 }),
      assets.map(([id, durationUs]) => ({
        clipId: `clip-${id}`,
        asset: {
          id,
          uri: `file:///${id}.mp4`,
          kind: 'video' as const,
          durationUs,
          width: 1920,
          height: 1080,
        },
      })),
      0
    ).clips
  )

const clips = clipsOf(['a', 10_000_000], ['b', 10_000_000])

test('a zoomed-out timeline needs no detail thumbnails', () => {
  expect(detailStepUs(60)).toBeNull()
})

test('the detail step follows the tile width down to a quarter second', () => {
  expect(detailStepUs(111.99)).toBeNull()
  expect(detailStepUs(112)).toBe(500_000)
  expect(detailStepUs(223.99)).toBe(500_000)
  expect(detailStepUs(224)).toBe(250_000)
  expect(detailStepUs(150)).toBe(500_000)
  expect(detailStepUs(600)).toBe(250_000)
  expect(detailStepUs(1800)).toBe(250_000)
})

test('detail covers the stretch of each clip around the playhead', () => {
  expect(detailRanges(clips, 9_000_000, 2_000_000, 500_000)).toEqual([
    { assetId: 'a', startUs: 7_000_000, count: 6 },
    { assetId: 'b', startUs: 0, count: 2 },
  ])
})

test('detail is capped so a long visible stretch cannot start a decode storm', () => {
  expect(detailRanges(clips, 5_000_000, 60_000_000, 250_000)[0]?.count).toBe(40)
  expect(
    detailRanges(
      clipsOf(['long', 600_000_000]),
      300_000_000,
      300_000_000,
      250_000
    )[0]?.count
  ).toBe(48)
})

test('detail excludes a clip touching the left boundary but keeps fractional overlaps', () => {
  expect(detailRanges(clips, 11_000_000, 1_000_000, 500_000)).toEqual([
    { assetId: 'b', startUs: 0, count: 4 },
  ])
  expect(detailRanges(clips, 11_000_000, 1_000_000.5, 500_000)).toEqual([
    { assetId: 'a', startUs: 9_500_000, count: 1 },
    { assetId: 'b', startUs: 0, count: 5 },
  ])
})

test('obsolete zoom requests skip generation and decoding', async () => {
  const calls: string[] = []
  const generate = async () => {
    calls.push('generate')
    return ['frame']
  }
  const decode = async (uris: string[]) => {
    calls.push('decode')
    return uris
  }
  expect(await loadDetailImages(() => false, generate, decode)).toEqual([])
  expect(calls).toEqual([])
  const state = { revision: 1 }
  const stale = loadDetailImages(() => state.revision === 1, generate, decode)
  state.revision++
  expect(await stale).toEqual([])
  expect(calls).toEqual(['generate'])
  expect(
    await loadDetailImages(() => state.revision === 2, generate, decode)
  ).toEqual(['frame'])
  expect(calls).toEqual(['generate', 'generate', 'decode'])
})
