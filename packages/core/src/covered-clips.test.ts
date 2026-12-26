import { describe, expect, test } from 'bun:test'
import { withoutCoveredClips } from './covered-clips.ts'
import { videoAsset } from './fixtures.test-support.ts'
import {
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  createProject,
  type Overlay,
  type Project,
} from './project.ts'

const clip = (id: string): Clip => ({
  ...CLIP_FRAMING,
  id,
  assetId: 'video',
  inUs: 0,
  outUs: 1_000_000,
  volume: 0,
  filter: null,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
})

const cover: Overlay = {
  id: 'cover',
  assetId: 'room',
  startUs: 0,
  inUs: 0,
  outUs: 2_000_000,
  transform: CLIP_TRANSFORM,
  keyframes: [],
  volume: 0,
}

const project = (
  overlay: Partial<Overlay> = {},
  change: Partial<Clip> = {}
): Project => ({
  ...createProject({ id: 'p', name: 'P', now: 0 }),
  canvas: { width: 1920, height: 1080, fps: 30 },
  assets: {
    video: videoAsset('video', 5_000_000),
    room: {
      id: 'room',
      uri: 'file:///room.jpg',
      width: 1280,
      height: 720,
      kind: 'image',
      durationUs: 0,
    },
  },
  clips: [{ ...clip('a'), ...change }, clip('b'), clip('c')],
  overlays: [{ ...cover, ...overlay }],
})

describe('covered clips', () => {
  test('are replaced by the picture that hides them', () => {
    const shown = withoutCoveredClips(project())
    expect(shown.overlays).toEqual([])
    expect(shown.clips.map(({ id, assetId }) => [id, assetId])).toEqual([
      ['a', 'room'],
      ['c', 'video'],
    ])
    expect(shown.clips[0]?.outUs).toBe(2_000_000)
  })

  test.each([
    ['moves off the frame', { transform: { ...CLIP_TRANSFORM, x: 0.6 } }],
    ['is smaller', { transform: { ...CLIP_TRANSFORM, scale: 0.9 } }],
    ['is see-through', { transform: { ...CLIP_TRANSFORM, opacity: 0.5 } }],
    ['starts later', { startUs: 10 }],
    ['ends inside a clip', { outUs: 1_500_000 }],
  ])('stay when the picture %s', (_, overlay) => {
    const kept = project(overlay)
    expect(withoutCoveredClips(kept)).toBe(kept)
  })

  test('stay when they are heard', () => {
    const kept = project({}, { volume: 1 })
    expect(withoutCoveredClips(kept)).toBe(kept)
  })
})
