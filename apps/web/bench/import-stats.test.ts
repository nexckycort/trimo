import { expect, test } from 'bun:test'
import { gapStats } from './import-stats'

test('counts playback gaps at the start and end and excludes idle frames', () => {
  expect(
    gapStats([0, 160, 220, 500], { fromMs: 100, toMs: 350 })
  ).toMatchObject({ frames: 2, fps: 8, maxMs: 130 })
})

test('a playback window without a submitted frame is entirely stalled', () => {
  expect(gapStats([], { fromMs: 50, toMs: 500 })).toMatchObject({
    frames: 0,
    fps: 0,
    maxMs: 450,
  })
})
