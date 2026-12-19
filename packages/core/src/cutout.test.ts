import { describe, expect, test } from 'bun:test'
import { addVideoAudio } from './audio.ts'
import {
  applyCutout,
  canCutout,
  cutoutFeatherOf,
  cutoutSource,
  DEFAULT_CUTOUT_FEATHER,
  MAX_CUTOUT_US,
  matteAssetIds,
  mediaAssets,
  pictureAssets,
  removeCutout,
  setCutoutFeather,
} from './cutout.ts'
import { toEngineTimeline } from './engine.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { addOverlay, trimOverlay } from './overlays.ts'
import type { Asset, Project } from './project.ts'
import { pruneAssets } from './timeline.ts'

const matte = (id: string, kind: 'video' | 'image' = 'video'): Asset => ({
  id,
  uri: `file:///media/${id}.${kind === 'video' ? 'mp4' : 'png'}`,
  kind,
  durationUs: kind === 'video' ? 4_000_000 : 0,
  width: 360,
  height: 202,
})

const withPip = (durationUs = 4_000_000) =>
  addOverlay(
    projectWith(videoAsset('a', 10_000_000)),
    videoAsset('pip', durationUs),
    'o1',
    1_000_000
  )

const withPhoto = () =>
  addOverlay(
    projectWith(videoAsset('a', 10_000_000)),
    imageAsset('photo'),
    'o1',
    0
  )

const cutOut = (project = withPip()) =>
  applyCutout(project, 'o1', matte('m1'), { inUs: 0, outUs: 4_000_000 })

const overlay = (project: Project) => {
  const first = project.overlays.at(0)
  if (!first) throw new Error('The project has no overlay')
  return first
}

describe('cutoutSource', () => {
  test('keys a video by its asset and the overlay range', () => {
    const trimmed = trimOverlay(withPip(), 'o1', 'start', 500_000)

    expect(cutoutSource(trimmed, overlay(trimmed))).toEqual({
      asset: videoAsset('pip', 4_000_000),
      range: { inUs: 500_000, outUs: 4_000_000 },
      key: 'matte-pip-500000-4000000',
    })
  })

  test('keys a photo by its asset alone', () => {
    const project = withPhoto()

    expect(cutoutSource(project, overlay(project))?.key).toBe('matte-photo-0-0')
  })
})

describe('canCutout', () => {
  test('accepts videos up to the limit and photos', () => {
    expect(canCutout(withPip(), overlay(withPip()))).toBe(true)
    expect(canCutout(withPhoto(), overlay(withPhoto()))).toBe(true)
  })

  test('refuses a video longer than the limit', () => {
    const long = withPip(MAX_CUTOUT_US + 1_000_000)

    expect(canCutout(long, overlay(long))).toBe(false)
  })
})

describe('applyCutout', () => {
  test('stores the matte as an asset and points the overlay at it', () => {
    const project = cutOut()

    expect(project.assets.m1).toEqual(matte('m1'))
    expect(overlay(project).cutout).toEqual({
      matteAssetId: 'm1',
      inUs: 0,
      outUs: 4_000_000,
    })
  })

  test('ignores a matte that does not cover the overlay', () => {
    const project = withPip()

    expect(
      applyCutout(project, 'o1', matte('m1'), { inUs: 0, outUs: 3_000_000 })
    ).toBe(project)
  })

  test('applying the same matte again changes nothing', () => {
    const project = cutOut()

    expect(cutOut(project)).toBe(project)
  })

  test('accepts a still matte for a photo', () => {
    const project = applyCutout(withPhoto(), 'o1', matte('m2', 'image'), {
      inUs: 0,
      outUs: 0,
    })

    expect(overlay(project).cutout?.matteAssetId).toBe('m2')
  })

  test('ignores an unknown overlay', () => {
    const project = withPip()

    expect(
      applyCutout(project, 'nope', matte('m1'), { inUs: 0, outUs: 4_000_000 })
    ).toBe(project)
  })
})

describe('removeCutout', () => {
  test('turns the cutout off and keeps the feather', () => {
    const project = removeCutout(setCutoutFeather(cutOut(), 'o1', 0.8), 'o1')

    expect(overlay(project).cutout).toBeNull()
    expect(overlay(project).cutoutFeather).toBe(0.8)
  })

  test('without a cutout changes nothing', () => {
    const project = withPip()

    expect(removeCutout(project, 'o1')).toBe(project)
  })
})

describe('setCutoutFeather', () => {
  test('clamps and rounds the feather', () => {
    expect(overlay(setCutoutFeather(cutOut(), 'o1', 2)).cutoutFeather).toBe(1)
    expect(overlay(setCutoutFeather(cutOut(), 'o1', 0.333)).cutoutFeather).toBe(
      0.33
    )
  })

  test('the default feather changes nothing', () => {
    const project = cutOut()

    expect(cutoutFeatherOf(overlay(project))).toBe(DEFAULT_CUTOUT_FEATHER)
    expect(setCutoutFeather(project, 'o1', DEFAULT_CUTOUT_FEATHER)).toBe(
      project
    )
  })
})

describe('trimming a cut-out overlay', () => {
  test('stays inside the range the matte covers', () => {
    const trimmed = trimOverlay(
      trimOverlay(withPip(), 'o1', 'start', 1_000_000),
      'o1',
      'end',
      -1_000_000
    )
    const project = applyCutout(trimmed, 'o1', matte('m1'), {
      inUs: 1_000_000,
      outUs: 3_000_000,
    })

    expect(trimOverlay(project, 'o1', 'start', -500_000)).toBe(project)
    expect(trimOverlay(project, 'o1', 'end', 500_000)).toBe(project)
  })
})

describe('matte assets', () => {
  test('are listed and survive pruning while an overlay uses them', () => {
    const project = cutOut()

    expect(matteAssetIds(project)).toEqual(new Set(['m1']))
    expect(pruneAssets(project)).toBe(project)
  })

  test('are left out of the media assets', () => {
    const project = cutOut()

    expect(Object.keys(mediaAssets(project)).toSorted()).toEqual(['a', 'pip'])
  })

  test('without mattes the media assets are the project assets', () => {
    const project = withPip()

    expect(mediaAssets(project)).toBe(project.assets)
  })

  test('a video heard but never seen is left out of the picture assets', () => {
    const project = addVideoAudio(
      cutOut(),
      videoAsset('sound', 4_000_000),
      'a1',
      0
    )

    expect(Object.keys(pictureAssets(project)).toSorted()).toEqual(['a', 'pip'])
  })

  test('without mattes or sound-only videos the picture assets are the project assets', () => {
    const project = withPip()

    expect(pictureAssets(project)).toBe(project.assets)
  })

  test('are pruned once the cutout is off', () => {
    const project = pruneAssets(removeCutout(cutOut(), 'o1'))

    expect(project.assets.m1).toBeUndefined()
    expect(matteAssetIds(project).size).toBe(0)
  })
})

describe('toEngineTimeline', () => {
  test('sends the matte with its offset into the overlay range', () => {
    const project = trimOverlay(cutOut(), 'o1', 'start', 500_000)

    expect(toEngineTimeline(project).overlays[0]?.cutout).toEqual({
      uri: 'file:///media/m1.mp4',
      kind: 'video',
      offsetUs: 500_000,
      feather: DEFAULT_CUTOUT_FEATHER,
    })
  })

  test('sends no matte once the cutout is off', () => {
    expect(
      toEngineTimeline(removeCutout(cutOut(), 'o1')).overlays[0]?.cutout
    ).toBeNull()
  })
})
