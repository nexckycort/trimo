import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { audioAsset, imageAsset } from '../fixtures.test-support.ts'
import { setClipCrop } from '../framing.ts'
import { overlayEndUs } from '../overlays.ts'
import { decodeProject } from '../project-file.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate, swapSlots } from '../template.ts'
import { projectEndUs } from '../timeline.ts'
import {
  arrangePicks,
  assignPicks,
  MAX_NESTED_PHOTOS,
  nestedPhotosTemplate,
  musicStartRange,
  removeTemplateMusic,
  setMusicStart,
  setTemplateMusic,
  syncNestedLayers,
  templateForPicks,
  templateSong,
} from './index.ts'

const template = nestedPhotosTemplate({
  name: 'Nested',
  words: { left: 'my 2026', right: 'in pictures' },
  poster: { uri: 'file:///poster.jpg', width: 1440, height: 1080 },
  song: { uri: 'file:///song.m4a', durationUs: 26_900_000 },
})

const photo = (id: string, width: number, height: number): Asset => ({
  ...imageAsset(id),
  width,
  height,
})

const made = (picks: readonly Asset[]) => {
  const project = projectFromTemplate(
    templateForPicks(template, picks),
    assignPicks(template, picks),
    {
      id: 'p1',
      name: 'Mine',
      now: 1,
    }
  )
  if (!project) throw new Error('The picks do not fit')
  return syncNestedLayers(arrangePicks(project))
}

const photos = Array.from({ length: 14 }, (_, index) =>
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

test('is a valid project of any length', () => {
  expect(Schema.is(Project)(template.project)).toBe(true)
  const long = made(
    Array.from({ length: MAX_NESTED_PHOTOS }, (_, index) =>
      photo(`photo-${index}`, 1200, 1600)
    )
  )
  expect(Schema.is(Project)(long)).toBe(true)
  expect(projectEndUs(long)).toBe(300_000 + 19 * 1_400_000)
  expect(toEngineTimeline(long).durationUs).toBe(projectEndUs(long))
  expect(long.texts.every((text) => text.endUs === projectEndUs(long))).toBe(
    true
  )
})

test('has one slot for each photo, and repeats them when there are too few', () => {
  const ids = (count: number) =>
    assignPicks(template, photos.slice(0, count)).map((pick) => pick?.id)
  expect(ids(14)).toEqual(photos.map((asset) => asset.id))
  expect(ids(2)).toEqual(['photo-0', 'photo-1', 'photo-0'])
  expect(ids(0)).toEqual(Array.from({ length: 10 }, () => undefined))
})

test('comes with its song, as long as the video', () => {
  const song = templateSong(template)!
  ;[3, 10, MAX_NESTED_PHOTOS].forEach((count) => {
    const project = made(
      Array.from({ length: count }, (_, index) => photo(`p-${index}`, 4, 3))
    )
    expect(project.assets[song.id]).toEqual(song)
    expect(project.audioClips).toHaveLength(1)
    expect(project.audioClips[0]).toMatchObject({
      assetId: song.id,
      startUs: 0,
      inUs: 0,
      outUs: projectEndUs(project),
    })
  })
})

test('plays the chosen song for as long as it lasts, up to the end of the video', () => {
  const project = made(photos)
  const long = setTemplateMusic(project, audioAsset('long', 200_000_000))
  expect(projectEndUs(long)).toBe(projectEndUs(project))
  const short = setTemplateMusic(long, audioAsset('short', 5_000_000))
  expect(short.audioClips).toHaveLength(1)
  expect(short.audioClips[0]).toMatchObject({ assetId: 'short', outUs: 5e6 })
  expect(Schema.is(Project)(short)).toBe(true)
  const video: Asset = { ...audioAsset('clip', 9_000_000), kind: 'video' }
  expect(setTemplateMusic(short, video).audioClips[0]?.assetId).toBe('clip')
  expect(setTemplateMusic(short, photo('p', 4, 3))).toBe(short)
  expect(removeTemplateMusic(short).audioClips).toEqual([])
})

test('plays the part of the song that was chosen', () => {
  const project = removeTemplateMusic(made(photos))
  const lengthUs = projectEndUs(project)
  const song = setTemplateMusic(project, audioAsset('long', 200_000_000))
  expect(musicStartRange(project)).toBeNull()
  expect(musicStartRange(song)).toMatchObject({
    inUs: 0,
    lengthUs,
    maxInUs: 200_000_000 - lengthUs,
  })
  const chorus = setMusicStart(song, 60_000_000.4)
  expect(chorus.audioClips[0]).toMatchObject({
    startUs: 0,
    inUs: 60_000_000,
    outUs: 60_000_000 + lengthUs,
  })
  expect(projectEndUs(chorus)).toBe(lengthUs)
  expect(setMusicStart(chorus, 60_000_000)).toBe(chorus)
  expect(setMusicStart(song, 999_000_000).audioClips[0]?.outUs).toBe(2e8)
  expect(setMusicStart(chorus, -5).audioClips[0]?.inUs).toBe(0)
  const short = setTemplateMusic(project, audioAsset('short', 5_000_000))
  expect(musicStartRange(short)?.maxInUs).toBe(0)
  expect(setMusicStart(short, 3_000_000)).toBe(short)
  expect(setMusicStart(project, 3_000_000)).toBe(project)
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
        overlays.filter(
          (other) =>
            other.startUs <= overlay.startUs &&
            overlay.startUs < overlayEndUs(other)
        ).length
      ).toBeLessThanOrEqual(2)
    )
  })

  test('follow the photos when two slots are swapped or reframed', () => {
    const swapped = syncNestedLayers(
      arrangePicks(swapSlots(made(photos), 'photo-1', 'photo-2'))
    )
    expect(inner(swapped, 1).assetId).toBe('photo-1')
    const crop = { left: 0, right: 0.25, top: 0, bottom: 0 }
    const reframed = syncNestedLayers(
      setClipCrop(made(photos), 'photo-1', crop)
    )
    expect(inner(reframed, 1).mask?.x).toBeCloseTo(0.375)
  })

  test('leave other projects alone', () => {
    const project = { ...template.project, overlays: [] }
    expect(syncNestedLayers(project)).toBe(project)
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
