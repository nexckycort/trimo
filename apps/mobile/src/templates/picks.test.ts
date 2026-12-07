import { describe, expect, test } from 'bun:test'
import type { Asset } from '@trimo/core'
import { droppedPicks } from './picks'

const asset = (id: string): Asset => ({
  id,
  uri: `file:///media/${id}.mp4`,
  kind: 'video',
  durationUs: 1_000_000,
  width: 1920,
  height: 1080,
})

describe('droppedPicks', () => {
  test('are the picks a new selection no longer uses', () => {
    const a = asset('a')
    const b = asset('b')

    expect(droppedPicks([a, undefined, b], [b, asset('c')])).toEqual([a])
  })
})
