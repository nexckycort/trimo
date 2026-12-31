import { describe, expect, test } from 'bun:test'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import {
  addOverlay,
  addOverlays,
  DEFAULT_TRANSFORM,
  deleteOverlay,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  moveOverlay,
  overlayEndUs,
  overlayTrimRangeUs,
  reorderOverlay,
  replaceOverlayMedia,
  setOverlayTransform,
  setOverlayVolume,
  trimOverlay,
} from './overlays.ts'
import { createProject } from './project.ts'
import { IMAGE_CLIP_US, MIN_CLIP_US, pruneAssets } from './timeline.ts'

const pip = videoAsset('pip', 4_000_000)
const photo = imageAsset('photo')

const base = () => projectWith(videoAsset('a', 10_000_000))

const withPip = (atUs = 1_000_000) => addOverlay(base(), pip, 'o1', atUs)

const withPhoto = (atUs = 1_000_000) => addOverlay(base(), photo, 'o1', atUs)

const rotate = (rotation: number) =>
  first(setOverlayTransform(withPip(), 'o1', { rotation })).transform.rotation

const stacked = () =>
  addOverlay(addOverlay(withPip(), photo, 'o2', 0), photo, 'o3', 0)

const order = (project: ReturnType<typeof withPip>) =>
  project.overlays.map((overlay) => overlay.id)

const first = (project: ReturnType<typeof withPip>) => {
  const overlay = project.overlays.at(0)
  if (!overlay) throw new Error('The project has no overlay')
  return overlay
}

describe('addOverlay', () => {
  test('places the whole video at the given time, centered at half size', () => {
    const project = withPip(1_500_000)

    expect(project.assets.pip).toBe(pip)
    expect(project.overlays).toEqual([
      {
        id: 'o1',
        assetId: 'pip',
        startUs: 1_500_000,
        inUs: 0,
        outUs: 4_000_000,
        transform: { x: 0.5, y: 0.5, scale: 0.5, rotation: 0, opacity: 1 },
        keyframes: [],
        volume: 1,
      },
    ])
  })

  test('shows a photo for the default image duration', () => {
    const overlay = first(withPhoto())

    expect([overlay.inUs, overlay.outUs]).toEqual([0, IMAGE_CLIP_US])
  })

  test('stacks new overlays on top', () => {
    const project = addOverlay(withPip(), photo, 'o2', 0)

    expect(project.overlays.map((overlay) => overlay.id)).toEqual(['o1', 'o2'])
  })

  test('starts early enough near the end to stay visible', () => {
    expect(first(withPip(12_000_000)).startUs).toBe(10_000_000 - MIN_CLIP_US)
    expect(first(withPip(-3_000_000)).startUs).toBe(0)
  })

  test('ignores audio, tiny videos and empty projects', () => {
    const project = base()
    const empty = createProject({ id: 'p', name: 'Empty', now: 0 })

    expect(addOverlay(project, audioAsset('song', 5_000_000), 'x', 0)).toBe(
      project
    )
    expect(
      addOverlay(project, videoAsset('blip', MIN_CLIP_US - 1), 'x', 0)
    ).toBe(project)
    expect(addOverlay(empty, pip, 'x', 0)).toBe(empty)
  })
})

describe('moveOverlay', () => {
  test('changes where the overlay starts but never before zero', () => {
    expect(first(moveOverlay(withPip(), 'o1', 2_000_000)).startUs).toBe(
      2_000_000
    )
    expect(first(moveOverlay(withPip(), 'o1', -1)).startUs).toBe(0)
  })

  test('returns the same project when nothing moves', () => {
    const project = withPip(1_000_000)

    expect(moveOverlay(project, 'o1', 1_000_000)).toBe(project)
    expect(moveOverlay(project, 'nope', 0)).toBe(project)
  })
})

describe('trimOverlay', () => {
  test('trimming a video start moves its start and source in together', () => {
    const overlay = first(trimOverlay(withPip(), 'o1', 'start', 500_000))

    expect([overlay.startUs, overlay.inUs, overlay.outUs]).toEqual([
      1_500_000, 500_000, 4_000_000,
    ])
    expect(overlayEndUs(overlay)).toBe(5_000_000)
  })

  test('a video end stops at the end of its source', () => {
    const overlay = first(trimOverlay(withPip(), 'o1', 'end', 9_000_000))

    expect(overlay.outUs).toBe(4_000_000)
  })

  test('a video start cannot reach before its source or the timeline', () => {
    const trimmed = trimOverlay(withPip(), 'o1', 'start', 1_000_000)
    const back = first(trimOverlay(trimmed, 'o1', 'start', -5_000_000))

    expect([back.startUs, back.inUs]).toEqual([1_000_000, 0])
  })

  test('keeps a minimum length', () => {
    const overlay = first(trimOverlay(withPip(), 'o1', 'start', 9_000_000))

    expect(overlay.outUs - overlay.inUs).toBe(MIN_CLIP_US)
  })

  test('a photo end can grow freely and its start keeps inUs at zero', () => {
    const longer = first(trimOverlay(withPhoto(), 'o1', 'end', 20_000_000))
    const later = first(trimOverlay(withPhoto(), 'o1', 'start', 1_000_000))
    const earlier = first(trimOverlay(withPhoto(), 'o1', 'start', -5_000_000))

    expect(longer.outUs).toBe(IMAGE_CLIP_US + 20_000_000)
    expect([later.startUs, later.inUs, later.outUs]).toEqual([
      2_000_000,
      0,
      IMAGE_CLIP_US - 1_000_000,
    ])
    expect([earlier.startUs, earlier.outUs]).toEqual([
      0,
      IMAGE_CLIP_US + 1_000_000,
    ])
  })

  test('reports how far each edge can move', () => {
    const overlay = first(trimOverlay(withPip(), 'o1', 'start', 1_000_000))

    expect(overlayTrimRangeUs(overlay, pip, 'start')).toEqual({
      minUs: -1_000_000,
      maxUs: 3_000_000 - MIN_CLIP_US,
    })
    expect(overlayTrimRangeUs(overlay, pip, 'end')).toEqual({
      minUs: MIN_CLIP_US - 3_000_000,
      maxUs: 0,
    })
  })
})

describe('setOverlayTransform', () => {
  test('applies a partial patch', () => {
    const overlay = first(
      setOverlayTransform(withPip(), 'o1', { x: 0.25, opacity: 0.5 })
    )

    expect(overlay.transform).toEqual({
      ...DEFAULT_TRANSFORM,
      x: 0.25,
      opacity: 0.5,
    })
  })

  test('clamps the position, scale and opacity', () => {
    const overlay = first(
      setOverlayTransform(withPip(), 'o1', {
        x: -1,
        y: 3,
        scale: 99,
        opacity: 2,
      })
    )
    const tiny = first(setOverlayTransform(withPip(), 'o1', { scale: 0 }))

    expect(overlay.transform).toEqual({
      x: 0,
      y: 1,
      scale: MAX_OVERLAY_SCALE,
      rotation: 0,
      opacity: 1,
    })
    expect(tiny.transform.scale).toBe(MIN_OVERLAY_SCALE)
  })

  test('normalizes the rotation to a half turn either way', () => {
    expect(rotate(270)).toBe(-90)
    expect(rotate(-190)).toBe(170)
    expect(rotate(540)).toBe(180)
    expect(rotate(45)).toBe(45)
  })

  test('ignores values that are not numbers', () => {
    const project = withPip()

    expect(setOverlayTransform(project, 'o1', { x: Number.NaN })).toBe(project)
  })

  test('returns the same project when nothing changes', () => {
    const project = withPip()

    expect(setOverlayTransform(project, 'o1', { scale: 0.5 })).toBe(project)
    expect(setOverlayTransform(project, 'nope', { scale: 1 })).toBe(project)
  })
})

describe('setOverlayVolume', () => {
  test('sets and clamps the volume', () => {
    expect(first(setOverlayVolume(withPip(), 'o1', 0.3)).volume).toBe(0.3)
    expect(first(setOverlayVolume(withPip(), 'o1', 7)).volume).toBe(1)
  })

  test('returns the same project for the same volume', () => {
    const project = withPip()

    expect(setOverlayVolume(project, 'o1', 1)).toBe(project)
  })
})

describe('reorderOverlay', () => {
  test('brings an overlay forward or sends it back one step', () => {
    expect(order(reorderOverlay(stacked(), 'o1', 1))).toEqual([
      'o2',
      'o1',
      'o3',
    ])
    expect(order(reorderOverlay(stacked(), 'o3', -1))).toEqual([
      'o1',
      'o3',
      'o2',
    ])
  })

  test('returns the same project at the top or bottom', () => {
    const project = stacked()

    expect(reorderOverlay(project, 'o3', 1)).toBe(project)
    expect(reorderOverlay(project, 'o1', -1)).toBe(project)
    expect(reorderOverlay(project, 'nope', 1)).toBe(project)
  })
})

const placed = () => {
  const moved = setOverlayTransform(withPhoto(), 'o1', {
    x: 0.2,
    y: 0.7,
    scale: 0.8,
    rotation: 30,
    opacity: 0.5,
  })
  return {
    ...moved,
    overlays: moved.overlays.map((overlay) => ({
      ...overlay,
      keyframes: [
        {
          offsetUs: 0,
          transform: overlay.transform,
          easing: 'linear' as const,
        },
      ],
      volume: 0.4,
      blend: 'screen' as const,
    })),
  }
}

describe('replaceOverlayMedia', () => {
  test('swaps the media and keeps the place, size, rotation, keyframes and timing', () => {
    const before = placed()
    const project = replaceOverlayMedia(before, 'o1', imageAsset('logo'))

    expect(project.assets.logo).toEqual(imageAsset('logo'))
    expect(first(project)).toEqual({ ...first(before), assetId: 'logo' })
  })

  test('a video keeps the overlay length when it is long enough', () => {
    const project = replaceOverlayMedia(
      placed(),
      'o1',
      videoAsset('long', 20_000_000)
    )

    expect(first(project)).toMatchObject({
      assetId: 'long',
      startUs: 1_000_000,
      inUs: 0,
      outUs: IMAGE_CLIP_US,
    })
  })

  test('a shorter video shortens the overlay to its own length', () => {
    const project = replaceOverlayMedia(
      placed(),
      'o1',
      videoAsset('short', 1_000_000)
    )

    expect(first(project)).toMatchObject({ inUs: 0, outUs: 1_000_000 })
  })

  test('a trimmed video overlay restarts the new media from its beginning', () => {
    const trimmed = trimOverlay(withPip(), 'o1', 'start', 1_000_000)
    const project = replaceOverlayMedia(trimmed, 'o1', imageAsset('logo'))

    expect(first(project)).toMatchObject({
      startUs: 2_000_000,
      inUs: 0,
      outUs: 3_000_000,
    })
  })

  test('drops the cutout, which was made from the old media', () => {
    const cut = {
      ...withPhoto(),
      overlays: withPhoto().overlays.map((overlay) => ({
        ...overlay,
        cutout: { matteAssetId: 'matte', inUs: 0, outUs: 0 },
      })),
    }

    expect(
      first(replaceOverlayMedia(cut, 'o1', imageAsset('logo'))).cutout
    ).toBeNull()
  })

  test('ignores audio, the same media, a too-short video and an unknown overlay', () => {
    const project = placed()

    expect(
      replaceOverlayMedia(project, 'o1', audioAsset('song', 5_000_000))
    ).toBe(project)
    expect(replaceOverlayMedia(project, 'o1', photo)).toBe(project)
    expect(
      replaceOverlayMedia(project, 'o1', videoAsset('blip', MIN_CLIP_US - 1))
    ).toBe(project)
    expect(replaceOverlayMedia(project, 'nope', imageAsset('logo'))).toBe(
      project
    )
  })

  test('the old media is pruned once nothing uses it', () => {
    const project = replaceOverlayMedia(placed(), 'o1', imageAsset('logo'))

    expect(Object.keys(pruneAssets(project).assets).sort()).toEqual([
      'a',
      'logo',
    ])
  })
})

describe('deleteOverlay', () => {
  test('removes the overlay', () => {
    expect(deleteOverlay(withPip(), 'o1').overlays).toEqual([])
  })

  test('returns the same project for an unknown overlay', () => {
    const project = withPip()

    expect(deleteOverlay(project, 'nope')).toBe(project)
  })
})

describe('pruneAssets', () => {
  test('keeps the assets overlays use', () => {
    const project = withPip()

    expect(pruneAssets(project)).toBe(project)
    expect(
      Object.keys(pruneAssets(deleteOverlay(project, 'o1')).assets)
    ).toEqual(['a'])
  })
})

test('a mixed overlay selection shares one clamped start and edits independently', () => {
  const project = base()
  const items = [photo, pip, videoAsset('short', 1)].map((asset) => ({
    asset,
    overlayId: asset.id,
  }))
  const added = addOverlays(project, items, 10_000_000)
  expect(order(added)).toEqual(['photo', 'pip'])
  expect(added.assets.short).toBeUndefined()
  expect(added.overlays.map((layer) => [layer.startUs, layer.outUs])).toEqual([
    [10_000_000 - MIN_CLIP_US, IMAGE_CLIP_US],
    [10_000_000 - MIN_CLIP_US, pip.durationUs],
  ])
  expect(moveOverlay(added, 'pip', 0).overlays[0]).toBe(added.overlays[0])
  expect(addOverlays(project, [], 0)).toBe(project)
  expect(addOverlays(project, items.slice(2), 0)).toBe(project)
})
