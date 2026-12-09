import { describe, expect, it, test } from 'bun:test'
import {
  batchRequest,
  granularSummary,
  normalizeTimelinePaths,
} from './edit-tools.ts'

test('granular edit results omit the full editor state', () => {
  expect(
    granularSummary({
      revision: 2,
      durationUs: 1_000,
      created: [],
      unchanged: [],
      state: { project: { id: 'private' } },
    })
  ).toEqual({ revision: 2, durationUs: 1_000, created: [], unchanged: [] })
})

test('invalid batch input throws synchronously', () => {
  expect(() => batchRequest(null)).toThrow()
})

describe('timeline media paths', () => {
  it('normalizes paths on each media lane for timeline compilation', () => {
    const normalized = normalizeTimelinePaths({
      clips: [{ media: { path: '/tmp/clip.mp4' } }],
      overlays: [{ media: { path: '/tmp/overlay.png' } }],
      audio: [{ media: { path: '/tmp/music.wav' } }],
    })
    const clips = normalized.timeline.clips
    const overlays = normalized.timeline.overlays
    const audio = normalized.timeline.audio
    expect(clips).toMatchObject([{ media: { assetId: expect.any(String) } }])
    expect(overlays).toMatchObject([{ media: { assetId: expect.any(String) } }])
    expect(audio).toMatchObject([{ media: { assetId: expect.any(String) } }])
    expect([...normalized.paths.values()]).toEqual([
      '/tmp/clip.mp4',
      '/tmp/overlay.png',
      '/tmp/music.wav',
    ])
  })

  it('leaves ordinary asset references untouched', () => {
    const normalized = normalizeTimelinePaths({
      clips: [{ media: { assetId: 'asset-1' } }],
    })
    expect(normalized.timeline.clips).toEqual([
      { media: { assetId: 'asset-1' } },
    ])
    expect(normalized.paths.size).toBe(0)
  })
})
