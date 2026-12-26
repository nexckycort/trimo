import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { imageAsset } from '../fixtures.test-support.ts'
import { setClipCrop } from '../framing.ts'
import { decodeProject } from '../project-file.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate, swapSlots } from '../template.ts'
import { projectEndUs } from '../timeline.ts'
import {
  arrangePicks,
  assignPicks,
  NESTED_PHOTOS_DURATION_US,
  NESTED_PHOTOS_SLOTS,
  nestedPhotosTemplate,
  syncNestedPhotos,
} from './index.ts'

const template = nestedPhotosTemplate({
  name: 'Nested',
  words: { left: 'my 2026', right: 'in pictures' },
  poster: { uri: 'file:///poster.jpg', width: 1440, height: 1080 },
  musicUri: 'file:///music.m4a',
})

const photo = (id: string, width: number, height: number): Asset => ({
  ...imageAsset(id),
  width,
  height,
})

const made = (picks: readonly Asset[]) => {
  const project = projectFromTemplate(template, assignPicks(template, picks), {
    id: 'p1',
    name: 'Mine',
    now: 1,
  })
  if (!project) throw new Error('The picks do not fit')
  return syncNestedPhotos(arrangePicks(project))
}

const photos = Array.from({ length: NESTED_PHOTOS_SLOTS }, (_, index) =>
  photo(`photo-${index}`, index % 2 ? 1080 : 1920, index % 2 ? 1920 : 1080)
)

const shownFrame = (project: Project, overlay: Overlay, step: number) => {
  const asset = project.assets[overlay.assetId]
  const transform = overlay.keyframes[step]?.transform
  if (!asset || !transform) throw new Error('The overlay has no picture')
  const mask = overlay.mask
  const width = Math.min(1, (mask?.width ?? 2) * 0.8)
  const height = Math.min(1, (mask?.height ?? 2) * 0.8)
  const tall =
    (transform.scale * asset.height * project.canvas.width) /
    asset.width /
    project.canvas.height
  return {
    x: transform.x + ((mask?.x ?? 0.5) - 0.5) * transform.scale,
    y: transform.y + ((mask?.y ?? 0.5) - 0.5) * tall,
    width: width * transform.scale,
    height: height * tall,
  }
}

const inner = (project: Project, index: number) =>
  project.overlays.find((overlay) => overlay.id === `nested-inner-${index}`)!

test('is a valid project that ends with its music', () => {
  expect(Schema.is(Project)(template.project)).toBe(true)
  expect(projectEndUs(template.project)).toBe(NESTED_PHOTOS_DURATION_US)
  expect(toEngineTimeline(template.project).durationUs).toBe(
    NESTED_PHOTOS_DURATION_US
  )
})

test('repeats a few photos until every slot is full', () => {
  const picks = assignPicks(template, photos.slice(0, 3))
  expect(picks.map((pick) => pick?.id)).toEqual(
    Array.from({ length: 10 }, (_, index) => `photo-${index % 3}`)
  )
  expect(assignPicks(template, [])).toEqual(
    Array.from({ length: 10 }, () => undefined)
  )
})

describe('nested photos', () => {
  test('show each photo inside the next one with the shape of the canvas', () => {
    const project = made(photos)
    project.clips.slice(1).forEach((_, index) => {
      const overlay = inner(project, index + 1)
      expect(overlay.assetId).toBe(`photo-${index}`)
      overlay.keyframes.forEach((_keyframe, step) => {
        const frame = shownFrame(project, overlay, step)
        expect(frame.width).toBeCloseTo(frame.height, 5)
      })
      expect(shownFrame(project, overlay, 7).width).toBeCloseTo(0.22, 5)
    })
  })

  test('stay on the same spot of the photo behind while it zooms out', () => {
    const project = made(photos)
    project.clips.slice(1).forEach((clip, index) => {
      const spots = clip.keyframes.map((keyframe, step) => {
        const frame = shownFrame(project, inner(project, index + 1), step)
        const { x, y, scale } = keyframe.transform
        return {
          x: (frame.x - x) / scale,
          y: (frame.y - y) / scale,
          width: frame.width / scale,
        }
      })
      spots.forEach((spot) => {
        expect(spot.x).toBeCloseTo(spots[0]?.x ?? 0, 5)
        expect(spot.y).toBeCloseTo(spots[0]?.y ?? 0, 5)
        expect(spot.width).toBeCloseTo(0.22, 5)
      })
    })
  })

  test('leave no gap around the photo behind', () => {
    made(photos)
      .clips.flatMap((clip) => clip.keyframes)
      .forEach(({ transform: { x, y, scale } }) => {
        ;[x, y].forEach((center) => {
          expect(center - scale / 2).toBeLessThan(1e-6)
          expect(center + scale / 2).toBeGreaterThan(1 - 1e-6)
        })
      })
  })

  test('keep two photos over the main one at most', () => {
    const { overlays } = made(photos)
    overlays.forEach((overlay) =>
      expect(
        overlays.filter((other) => other.startUs === overlay.startUs).length
      ).toBeLessThanOrEqual(2)
    )
  })

  test('follow the photos when two slots are swapped or reframed', () => {
    const swapped = syncNestedPhotos(
      arrangePicks(swapSlots(made(photos), 'photo-1', 'photo-2'))
    )
    expect(inner(swapped, 1).assetId).toBe('photo-1')
    const crop = { left: 0, right: 0.25, top: 0, bottom: 0 }
    const reframed = syncNestedPhotos(
      setClipCrop(made(photos), 'photo-1', crop)
    )
    expect(inner(reframed, 1).mask?.x).toBeCloseTo(0.375)
  })

  test('leave other projects alone', () => {
    const project = { ...template.project, overlays: [] }
    expect(syncNestedPhotos(project)).toBe(project)
  })
})

test('opens a version 5 project', async () => {
  const decoded = decodeProject(
    await Bun.file(
      new URL('../../fixtures/projects/v5/keyframed-clip.json', import.meta.url)
    ).text()
  )
  expect(decoded).toMatchObject({ _tag: 'Ok', migratedFrom: 5 })
  if (decoded._tag !== 'Ok') return
  expect(decoded.project.clips[0]?.keyframes[0]?.transform.y).toBe(0.9)
})
