import { describe, expect, test } from 'bun:test'
import { createProject } from '@trimo/core'
import { videoAsset } from '../fixtures.test-support.ts'
import { handleClipOp } from './clip-ops.ts'

const asset = videoAsset('asset', 'media/a.mp4', 1920, 1080)
const project = createProject({ id: 'p', name: 'P', now: 0 })
const context = { media: () => asset, newId: () => 'generated' }

describe('clip operations', () => {
  test('adds a clip and honors range and index', () => {
    const added = handleClipOp(
      handleClipOp(
        project,
        { op: 'add_clip', media: { assetId: 'asset' }, id: 'existing' },
        context
      ),
      {
        index: 0,
        op: 'add_clip',
        media: { assetId: 'asset' },
        id: 'clip',
        inUs: 1_000_000,
        outUs: 6_000_000,
      },
      context
    )
    expect(added.clips).toMatchObject([
      { id: 'clip', inUs: 1_000_000, outUs: 6_000_000 },
      { id: 'existing' },
    ])
  })

  test('moves a clip to its requested order', () => {
    const two = handleClipOp(
      handleClipOp(
        project,
        { op: 'add_clip', media: { assetId: 'asset' }, id: 'a' },
        context
      ),
      { op: 'add_clip', media: { assetId: 'asset' }, id: 'b' },
      context
    )
    expect(
      handleClipOp(
        two,
        { op: 'move_clip', clipId: 'b', toIndex: 0 },
        context
      ).clips.map((clip) => clip.id)
    ).toEqual(['b', 'a'])
  })

  test('trims a clip edge', () => {
    const added = handleClipOp(
      project,
      { op: 'add_clip', media: { assetId: 'asset' }, id: 'clip' },
      context
    )
    expect(
      handleClipOp(
        added,
        { op: 'trim_clip', clipId: 'clip', edge: 'start', deltaUs: 1_000_000 },
        context
      ).clips[0]?.inUs
    ).toBe(1_000_000)
  })

  test('splits a clip at the playhead', () => {
    const added = handleClipOp(
      project,
      { op: 'add_clip', media: { assetId: 'asset' }, id: 'clip' },
      context
    )
    const split = handleClipOp(
      added,
      { op: 'split_clip', atUs: 4_000_000, newClipId: 'tail' },
      context
    )
    expect(split.clips.map((clip) => clip.id)).toEqual(['clip', 'tail'])
  })
})
