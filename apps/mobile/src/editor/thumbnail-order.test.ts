import { expect, test } from 'bun:test'
import {
  type Asset,
  addOverlay,
  createProject,
  insertClips,
  layoutClips,
} from '@trimo/core'
import { assetDistances, nearestFirst } from './thumbnail-order'

const video = (id: string): Asset => ({
  id,
  uri: `file:///${id}.mp4`,
  kind: 'video',
  durationUs: 10_000_000,
  width: 1920,
  height: 1080,
})

const projectOf = (...ids: string[]) =>
  insertClips(
    createProject({ id: 'p', name: 'p', now: 0 }),
    ids.map((id, index) => ({ clipId: `clip-${index}`, asset: video(id) })),
    0
  )

const distancesAt = (project: ReturnType<typeof projectOf>, atUs: number) =>
  Object.fromEntries(
    assetDistances(layoutClips(project.clips), project.overlays, atUs)
  )

test('a clip under the playhead is nearest and the rest follow on both sides', () => {
  expect(distancesAt(projectOf('a', 'b', 'c', 'd'), 24_000_000)).toEqual({
    a: 14_000_000,
    b: 4_000_000,
    c: 0,
    d: 6_000_000,
  })
})

test('an asset used by several clips counts once, from its nearest clip', () => {
  expect(distancesAt(projectOf('a', 'b', 'b', 'a', 'b'), 38_000_000)).toEqual({
    a: 0,
    b: 2_000_000,
  })
})

test('an overlay counts from its start, where its picture is drawn', () => {
  const project = addOverlay(
    projectOf('a', 'b', 'c'),
    video('pip'),
    'o1',
    12_000_000
  )
  expect(distancesAt(project, 20_000_000).pip).toBe(8_000_000)
  expect(distancesAt(project, 11_000_000).pip).toBe(1_000_000)
})

test('an overlay brings the asset of a far clip closer', () => {
  const project = addOverlay(
    projectOf('a', 'b', 'c'),
    video('a'),
    'o1',
    25_000_000
  )
  expect(distancesAt(project, 26_000_000).a).toBe(1_000_000)
})

test('media without a place on the timeline has no distance', () => {
  const project = projectOf('a', 'b')
  expect(
    distancesAt({ ...project, clips: project.clips.slice(0, 1) }, 0)
  ).toEqual({ a: 0 })
  expect(distancesAt({ ...project, clips: [] }, 0)).toEqual({})
})

test('distances follow the playhead and are kept while it rests', () => {
  const project = projectOf('a', 'b', 'c')
  const playhead = { us: 0 }
  const distances = nearestFirst(
    layoutClips(project.clips),
    project.overlays,
    () => playhead.us
  )
  const atStart = distances()
  expect(distances()).toBe(atStart)
  expect(atStart.get('c')).toBe(20_000_000)

  playhead.us = 29_000_000
  expect(distances().get('c')).toBe(0)
  expect(distances().get('a')).toBe(19_000_000)
})
