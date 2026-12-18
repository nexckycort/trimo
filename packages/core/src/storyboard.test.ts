import { expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  addStoryboardMarkers,
  canMoveShot,
  decodeStoryboard,
  encodeStoryboard,
  moveShot,
  type Shot,
} from './storyboard.ts'

const shot = (id: string, cueUs: number | null = null): Shot => ({
  id,
  cueUs,
  title: id,
  status: 'planned',
  notes: 'Check framing',
})

test('a missing storyboard opens empty', () => {
  expect(decodeStoryboard(null)).toEqual({ _tag: 'Ok', shots: [] })
})

test('keeps shots, ordered notes and zero cues when the storyboard is reopened', () => {
  const shots: Shot[] = [
    shot('intro', 0),
    { ...shot('outro'), status: 'inCut', notes: 'City\\nLights' },
  ]
  expect(decodeStoryboard(encodeStoryboard(shots))).toEqual({
    _tag: 'Ok',
    shots,
  })
})

test('rejects corrupt, newer, duplicate and invalid storyboard records', () => {
  expect(decodeStoryboard(' '.repeat(650_001) + encodeStoryboard([]))).toEqual({
    _tag: 'Corrupt',
  })
  expect(decodeStoryboard('not JSON')).toEqual({ _tag: 'Corrupt' })
  expect(decodeStoryboard('{"version":2,"shots":[]}')).toEqual({
    _tag: 'Corrupt',
  })
  expect(decodeStoryboard(encodeStoryboard([shot('a'), shot('a')]))).toEqual({
    _tag: 'Corrupt',
  })
  expect(decodeStoryboard(encodeStoryboard([shot('a', -1)]))).toEqual({
    _tag: 'Corrupt',
  })
  expect(
    decodeStoryboard(
      encodeStoryboard([{ ...shot('a'), notes: 'x'.repeat(801) }])
    )
  ).toEqual({ _tag: 'Corrupt' })
})

test('moves a shot without mutating it or its neighbors', () => {
  const shots = [shot('a'), shot('b'), shot('c')]
  expect(moveShot(shots, 'c', -1, 'all').map((item) => item.id)).toEqual([
    'a',
    'c',
    'b',
  ])
  expect(moveShot(shots, 'a', -1, 'all')).toBe(shots)
  expect(moveShot(shots, 'missing', 1, 'all')).toBe(shots)
  expect(shots.map((item) => item.id)).toEqual(['a', 'b', 'c'])
})

test('moves to the nearest visible shot across hidden shots in either direction', () => {
  const shots = [
    shot('a'),
    { ...shot('b'), status: 'filmed' },
    shot('c'),
    shot('d'),
  ] as const
  expect(canMoveShot(shots, 'c', -1, 'planned')).toBe(true)
  expect(moveShot(shots, 'c', -1, 'planned')).toEqual([
    shots[2],
    shots[0],
    shots[1],
    shots[3],
  ])
  expect(canMoveShot(shots, 'a', 1, 'planned')).toBe(true)
  expect(moveShot(shots, 'a', 1, 'planned')).toEqual([
    shots[1],
    shots[2],
    shots[0],
    shots[3],
  ])
})

test('keeps the same board at both visible edges', () => {
  const shots: Shot[] = [
    shot('a'),
    { ...shot('b'), status: 'filmed' },
    shot('c'),
  ]
  expect(canMoveShot(shots, 'b', -1, 'filmed')).toBe(false)
  expect(canMoveShot(shots, 'b', 1, 'filmed')).toBe(false)
  expect(moveShot(shots, 'b', -1, 'filmed')).toBe(shots)
  expect(moveShot(shots, 'b', 1, 'filmed')).toBe(shots)
})

test('copies only in-range marks once and preserves existing markers', () => {
  const empty = projectWith()
  const project = {
    ...projectWith(videoAsset('asset', 3_000_000)),
    markers: [{ id: 'beat', timeUs: 1_850_000 }],
  }
  const shots = [
    shot('start', 0),
    shot('no-cue'),
    shot('keep beat', 1_840_000),
    shot('extra', 2_000_000),
    shot('later', 6_000_000),
  ]
  let counter = 0
  const nextId = () => 'marker-' + ++counter
  const next = addStoryboardMarkers(project, shots, nextId)
  expect(next.markers.map((marker) => marker.timeUs)).toEqual([
    0, 1_850_000, 2_000_000,
  ])
  expect(next.markers[1]?.id).toBe('beat')
  expect(addStoryboardMarkers(next, shots, nextId)).toBe(next)
  expect(addStoryboardMarkers(empty, shots, nextId)).toBe(empty)
})
