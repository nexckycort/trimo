import { expect, test } from 'bun:test'
import {
  type Asset,
  addOverlay,
  createProject,
  insertClips,
  layoutClips,
} from '@trimo/core'
import {
  assetDistances,
  loadOrder,
  passKey,
  type ThumbnailPass,
} from './thumbnail-order'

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

const orderOf = (count: number) => {
  const ids = Array.from({ length: count }, (_, index) => `v${index}`)
  const project = projectOf(...ids)
  const playhead = { us: 0 }
  const order = loadOrder(
    ids,
    layoutClips(project.clips),
    project.overlays,
    () => playhead.us
  )
  const inOrder = (...passes: ThumbnailPass[]) =>
    ids
      .flatMap((id) => passes.map((pass) => passKey(id, pass)))
      .sort((a, b) => order().get(a)! - order().get(b)!)
  return { playhead, order, inOrder }
}

test('the order follows the playhead and is kept while it rests', () => {
  const { playhead, order, inOrder } = orderOf(3)
  expect(order()).toBe(order())
  expect(inOrder('cover')).toEqual(['cover:v0', 'cover:v1', 'cover:v2'])

  playhead.us = 29_000_000
  expect(inOrder('cover')).toEqual(['cover:v2', 'cover:v1', 'cover:v0'])
})

test('a small project loads its strips in turn, every coarse one first', () => {
  const { playhead, inOrder } = orderOf(3)
  playhead.us = 29_000_000
  expect(inOrder('full', 'coarse')).toEqual([
    'coarse:v0',
    'coarse:v1',
    'coarse:v2',
    'full:v0',
    'full:v1',
    'full:v2',
  ])
})

test('a larger project loads its strips nearest first', () => {
  const { playhead, inOrder } = orderOf(21)
  playhead.us = 209_000_000
  expect(inOrder('coarse', 'full').slice(0, 4)).toEqual([
    'coarse:v20',
    'full:v20',
    'coarse:v19',
    'full:v19',
  ])
})

test('media without a place loads its cover last', () => {
  const project = projectOf('a')
  const order = loadOrder(
    ['spare', 'other', 'a'],
    layoutClips(project.clips),
    project.overlays,
    () => 0
  )
  const cover = (id: string) => order().get(passKey(id, 'cover'))!
  expect(cover('spare')).toBeGreaterThan(cover('a'))
  expect(cover('spare') - cover('other')).toBe(0)
})
