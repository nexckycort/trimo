import { expect, test } from 'bun:test'
import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import { resolveSources } from './sources.ts'

const asset = (id: string, uri: string) => ({
  id,
  uri,
  kind: 'video' as const,
  width: 1920,
  height: 1080,
  durationUs: 2_000_000,
})

const timeline = toEngineTimeline(
  insertClips(
    createProject({ id: 'p', name: 'Sources', now: 0 }),
    [
      { clipId: 'a', asset: asset('a', 'media/a.mp4') },
      { clipId: 'b', asset: asset('b', 'media/b.mp4') },
      { clipId: 'c', asset: asset('c', 'media/c.mp4') },
    ],
    0
  )
)

test('video reads the proxy and audio the original, and bare URIs resolve against the page', () => {
  const original = new Blob(['original'])
  const proxy = new Blob(['proxy'])
  const imported = new Blob(['imported'])
  const resolved = resolveSources(
    timeline,
    { 'media/a.mp4': { original, proxy }, 'media/b.mp4': imported },
    'https://trimo.app/editor/'
  )
  expect(resolved.video).toEqual({
    'media/a.mp4': proxy,
    'media/b.mp4': imported,
    'media/c.mp4': 'https://trimo.app/editor/media/c.mp4',
  })
  expect(resolved.audio['media/a.mp4']).toBe(original)
  expect(resolved.audio['media/b.mp4']).toBe(imported)
})

test('a source still waiting for its proxy plays the original everywhere', () => {
  const original = new Blob(['original'])
  const resolved = resolveSources(
    timeline,
    { 'media/a.mp4': { original } },
    'https://trimo.app/'
  )
  expect(resolved.video['media/a.mp4']).toBe(original)
  expect(resolved.audio['media/a.mp4']).toBe(original)
})

test('LUTs use originals and preserve an unmapped project LUT path for OPFS', () => {
  const original = new Blob(['cube'])
  const luts = [
    'luts/stored.cube',
    'external.cube',
    'https://assets.example/remote.cube',
  ]
  const resolved = resolveSources(
    {
      ...timeline,
      segments: timeline.segments.map((segment, index) => ({
        ...segment,
        lut: { uri: luts[index]!, intensity: 1 },
      })),
    },
    { 'external.cube': { original, proxy: new Blob(['proxy']) } },
    'https://trimo.app/editor/'
  )
  expect(resolved.video[luts[0]!]).toBe(luts[0])
  expect(resolved.video[luts[1]!]).toBe(original)
  expect(resolved.video[luts[2]!]).toBe(luts[2])
  expect(resolved.audio[luts[0]!]).toBeUndefined()
})

test('a cutout matte resolves to its file and never plays as audio', () => {
  const matte = new Blob(['matte'])
  const withCutout = {
    ...timeline,
    overlays: [
      {
        ...timeline.segments[0]!,
        id: 'o',
        kind: 'video' as const,
        startUs: 0,
        chroma: null,
        mask: null,
        run: null,
        blend: 'normal' as const,
        cutout: {
          uri: 'media/matte-a-0-2000000.mp4',
          kind: 'video' as const,
          offsetUs: 0,
          feather: 0.3,
        },
      },
    ],
  }
  const resolved = resolveSources(
    withCutout,
    { 'media/matte-a-0-2000000.mp4': { original: matte } },
    'https://trimo.app/'
  )
  expect(resolved.video['media/matte-a-0-2000000.mp4']).toBe(matte)
  expect(resolved.audio['media/matte-a-0-2000000.mp4']).toBeUndefined()
})
