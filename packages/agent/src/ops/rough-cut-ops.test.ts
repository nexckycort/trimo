import { expect, test } from 'bun:test'
import {
  addImported,
  addMarkers,
  createProject,
  layoutClips,
  projectDurationUs,
  trimClip,
  type Asset,
} from '@trimo/core'
import { Schema } from 'effect'
import { EditOp } from './index.ts'
import { handleRoughCut } from './rough-cut-ops.ts'

const asset = (id: string): Asset => ({
  id,
  uri: id,
  kind: 'video',
  durationUs: 10_000_000,
  width: 1,
  height: 1,
})
const project = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [asset('a')],
  () => 'c'
)
const newId = () => 'piece'

test('remove_silences removes the silent source ranges with padding', () => {
  const result = handleRoughCut(
    project,
    {
      op: 'remove_silences',
      assetId: 'a',
      silences: [{ startUs: 2_000_000, endUs: 4_000_000 }],
      paddingUs: 250_000,
    },
    newId
  )

  expect(result.clips.map((clip) => [clip.inUs, clip.outUs])).toEqual([
    [0, 2_250_000],
    [3_750_000, 10_000_000],
  ])
  expect(projectDurationUs(result)).toBe(8_500_000)
})

test('remove_silences limits the cut to the listed clips', () => {
  const two = addImported(project, [asset('a')], () => 'd')
  const result = handleRoughCut(
    two,
    {
      op: 'remove_silences',
      assetId: 'a',
      silences: [{ startUs: 2_000_000, endUs: 4_000_000 }],
      clipIds: ['d'],
      paddingUs: 0,
    },
    newId
  )

  expect(result.clips[0]?.id).toBe('c')
  expect(result.clips[0]?.outUs).toBe(10_000_000)
  expect(result.clips).toHaveLength(3)
})

test('remove_silences without silences changes nothing', () => {
  expect(
    handleRoughCut(
      project,
      { op: 'remove_silences', assetId: 'a', silences: [] },
      newId
    )
  ).toBe(project)
})

test('snap_cuts_to_beat rolls a cut onto a marker within the tolerance', () => {
  const trimmed = trimClip(
    trimClip(
      addImported(project, [asset('a')], () => 'd'),
      'c',
      'end',
      -4_000_000
    ),
    'd',
    'end',
    -4_000_000
  )
  const marked = addMarkers(trimmed, [{ id: 'm', timeUs: 6_100_000 }])

  const result = handleRoughCut(
    marked,
    { op: 'snap_cuts_to_beat', toleranceUs: 200_000 },
    newId
  )

  expect(layoutClips(result.clips)[1]?.startUs).toBe(6_100_000)
  expect(
    handleRoughCut(
      marked,
      { op: 'snap_cuts_to_beat', toleranceUs: 50_000 },
      newId
    )
  ).toBe(marked)
})

test('the schema decodes both operations', () => {
  const decode = Schema.decodeUnknownSync(EditOp)

  expect(decode({ op: 'remove_silences', assetId: 'a', silences: [] }).op).toBe(
    'remove_silences'
  )
  expect(decode({ op: 'snap_cuts_to_beat' }).op).toBe('snap_cuts_to_beat')
  expect(() =>
    decode({ op: 'remove_silences', assetId: 'a', silences: [{ startUs: 1 }] })
  ).toThrow()
})
