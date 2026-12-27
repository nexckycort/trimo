import { expect, test } from 'bun:test'
import { addImported, createProject } from '@trimo/core'
import { videoAsset } from '../fixtures.test-support.ts'
import { handleLaneOp } from './lane-ops.ts'

const asset = videoAsset('a', 'a', 1)
const project = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [asset],
  () => 'c'
)
const newId = () => 'generated'

test('adds and updates filter segments', () => {
  const added = handleLaneOp(
    project,
    {
      op: 'add_filter_segment',
      kind: 'warm',
      startUs: 0,
      endUs: 2_000_000,
      intensity: 0.3,
      id: 'f',
    },
    newId
  )
  expect(added.filters?.[0]).toMatchObject({ endUs: 2_000_000, intensity: 0.3 })
  const updated = handleLaneOp(
    added,
    {
      op: 'update_filter_segment',
      filterId: 'f',
      intensity: 0.4,
      endUs: 1_000_000,
    },
    newId
  )
  expect(updated.filters?.[0]).toMatchObject({
    endUs: 1_000_000,
    intensity: 0.4,
  })
})
test('update_filter_segment computes the new end from its moved position', () => {
  const added = handleLaneOp(
    project,
    {
      op: 'add_filter_segment',
      kind: 'warm',
      startUs: 0,
      endUs: 3_000_000,
      id: 'f',
    },
    newId
  )
  const updated = handleLaneOp(
    added,
    {
      op: 'update_filter_segment',
      filterId: 'f',
      startUs: 5_000_000,
      endUs: 9_000_000,
    },
    newId
  )
  expect(updated.filters?.[0]).toMatchObject({
    startUs: 5_000_000,
    endUs: 9_000_000,
  })
})

test('sets main and audio track mute states', () => {
  expect(
    handleLaneOp(
      project,
      { op: 'set_track_muted', track: 'main', muted: true },
      newId
    ).mainTrackMuted
  ).toBe(true)
  const muted = handleLaneOp(
    project,
    { op: 'set_track_muted', track: 1, muted: true },
    newId
  )
  expect(muted.audioTracks.map((track) => track.muted)).toEqual([false, true])
})

test('clears and adds markers', () => {
  const marked = handleLaneOp(
    project,
    { op: 'set_markers', add: [1_000_000] },
    newId
  )
  expect(marked.markers).toEqual([{ id: 'generated', timeUs: 1_000_000 }])
  expect(
    handleLaneOp(marked, { op: 'set_markers', clear: true }, newId).markers
  ).toEqual([])
})
