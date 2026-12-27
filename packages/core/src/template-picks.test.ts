import { describe, expect, test } from 'bun:test'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  decodePicks,
  droppedPicks,
  encodePicks,
  formatSlotDuration,
  pickFits,
} from './template-picks.ts'

describe('pickFits', () => {
  test('marks the picks shorter than their slot, and empty slots fit', () => {
    const project = projectWith(videoAsset('a', 2_000_000), imageAsset('b'))

    expect(pickFits(project, [videoAsset('short', 1_000_000)])).toEqual([
      false,
      true,
    ])
    expect(
      pickFits(project, [videoAsset('long', 3_000_000), imageAsset('c')])
    ).toEqual([true, true])
  })
})

describe('decodePicks', () => {
  test('restores the picks with their empty slots', () => {
    const picks = [videoAsset('a', 1_000_000), undefined, imageAsset('b')]

    expect(decodePicks(encodePicks(picks))).toEqual(picks)
  })

  test('is empty when the file is damaged', () => {
    expect(decodePicks('[{"id":1}]')).toEqual([])
    expect(decodePicks('[')).toEqual([])
  })
})

describe('droppedPicks', () => {
  test('keeps files referenced by another slot even after reordering', () => {
    const shared = imageAsset('shared')
    const removed = imageAsset('removed')
    expect(
      droppedPicks([shared, removed, shared], [undefined, { ...shared }])
    ).toEqual([removed])
    expect(droppedPicks([undefined, shared], [])).toEqual([shared])
  })

  test('are the picks a new selection no longer uses', () => {
    const a = videoAsset('a', 1_000_000)
    const b = videoAsset('b', 1_000_000)

    expect(
      droppedPicks([a, undefined, b], [b, videoAsset('c', 1_000_000)])
    ).toEqual([a])
  })
})

describe('formatSlotDuration', () => {
  test('shows tenths of a second', () => {
    expect(formatSlotDuration(200_000)).toBe('0.2s')
    expect(formatSlotDuration(3_049_000)).toBe('3.0s')
  })
})
