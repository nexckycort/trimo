import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import { toEngineTimeline } from '../engine.ts'
import { videoAsset } from '../fixtures.test-support.ts'
import { type Asset, type Overlay, Project } from '../project.ts'
import { projectFromTemplate, setSlotStart } from '../template.ts'
import { layoutClips, projectEndUs } from '../timeline.ts'
import {
  addStills,
  arrangePicks,
  assignPicks,
  MAX_NESTED_VIDEOS,
  maxPicksOf,
  missingStills,
  nestedVideosTemplate,
  syncNestedLayers,
  templateForPicks,
  templateSong,
} from './index.ts'

const image = { uri: 'file:///poster.jpg', width: 1280, height: 720 }
const template = nestedVideosTemplate({
  name: 'Nested',
  poster: image,
  dust: image,
  song: { uri: 'file:///song.m4a', durationUs: 22_950_000 },
})

const video = (id: string, durationUs = 20_000_000): Asset => ({
  ...videoAsset(id, durationUs),
  width: 1080,
  height: 1920,
})

const videos = (count: number) =>
  Array.from({ length: count }, (_, index) => video(`video-${index}`))

const made = (picks: readonly Asset[]) => {
  const all = assignPicks(template, picks)
  const project = projectFromTemplate(templateForPicks(template, all), all, {
    id: 'p1',
    name: 'Mine',
    now: 1,
  })
  if (!project) throw new Error('The picks do not fit')
  const arranged = arrangePicks(project)
  return syncNestedLayers(
    addStills(
      arranged,
      missingStills(arranged).map(({ stillId }) => ({
        ...image,
        id: stillId,
        kind: 'image',
        durationUs: 0,
      }))
    )
  )
}

const layersAt = (project: Project, timeUs: number) =>
  project.overlays.filter(
    (overlay) => overlay.startUs <= timeUs && timeUs < endOf(overlay)
  )
const endOf = (overlay: Overlay) =>
  overlay.startUs + overlay.outUs - overlay.inUs
const turnsOf = (project: Project) => layoutClips(project.clips).slice(1)
const innerOf = (project: Project, index: number) =>
  project.overlays.filter((overlay) =>
    overlay.id.startsWith(`video-nested-inner-${index}`)
  )

describe('nested videos', () => {
  test('last as long as the reference with eight videos', () => {
    const project = made(videos(8))
    expect(projectEndUs(project)).toBe(15_070_000)
    expect(Schema.is(Project)(template.project)).toBe(true)
    expect(Schema.is(Project)(project)).toBe(true)
    expect(toEngineTimeline(project).durationUs).toBe(15_070_000)
    expect(project.filters?.[0]?.endUs).toBe(15_070_000)
    expect(project.overlays.at(-1)?.outUs).toBe(15_070_000)
  })

  test('take twelve videos at most', () => {
    expect(maxPicksOf(template)).toBe(MAX_NESTED_VIDEOS)
    expect(made(videos(14)).clips).toHaveLength(12)
  })

  test('keep playing inside the next video from where they were', () => {
    const project = made(videos(8))
    turnsOf(project).forEach((turn, index) => {
      const before = project.clips[index]
      const [inner] = innerOf(project, index + 1)
      expect(inner).toMatchObject({
        assetId: before?.assetId,
        startUs: turn.startUs,
        inUs: before?.outUs,
      })
      expect(inner && endOf(inner)).toBe(turn.endUs)
    })
  })

  test('decode one video over the main one at most', () => {
    const project = made(videos(12))
    turnsOf(project).forEach((turn) => {
      const kinds = layersAt(project, turn.startUs).map(
        (overlay) => project.assets[overlay.assetId]?.kind
      )
      expect(kinds.filter((kind) => kind === 'video')).toHaveLength(1)
      expect(kinds.length).toBeLessThanOrEqual(3)
    })
  })

  test('hide the smallest copy before it is too small to draw to scale', () => {
    const project = made(videos(8))
    const smallest = project.overlays.filter((overlay) =>
      overlay.id.startsWith('video-nested-innermost')
    )
    expect(smallest).toHaveLength(6)
    smallest.forEach((overlay) => {
      expect(overlay.outUs).toBeLessThan(700_000)
      overlay.keyframes
        .filter((keyframe) => keyframe.offsetUs < overlay.outUs)
        .forEach((keyframe) =>
          expect(keyframe.transform.scale).toBeGreaterThanOrEqual(0.05)
        )
    })
  })

  test('leave no gap around the video behind', () => {
    made(videos(12))
      .clips.flatMap((clip) => clip.keyframes)
      .forEach(({ transform: { x, y, scale } }) => {
        ;[x, y].forEach((center) => {
          expect(center - scale / 2).toBeLessThan(1e-6)
          expect(center + scale / 2).toBeGreaterThan(1 - 1e-6)
        })
      })
  })

  test('repeat a video that is too short to fill the next turn', () => {
    const project = made([video('brief', 700_000), ...videos(3)])
    const parts = innerOf(project, 1)
    const [turn] = turnsOf(project)
    expect(parts.map((part) => part.outUs - part.inUs)).toEqual([
      700_000, 700_000, 570_000,
    ])
    parts.forEach((part, index) => {
      expect(part.startUs).toBe((turn?.startUs ?? 0) + index * 700_000)
      expect(part.keyframes[0]?.offsetUs).toBe(0)
    })
    expect(parts[2]?.keyframes).toHaveLength(1)
    expect(Schema.is(Project)(project)).toBe(true)
  })

  test('close sooner when the last video is short', () => {
    const picks = [...videos(3), video('short', 2_400_000)]
    expect(turnsOf(made(picks)).at(-1)).toMatchObject({ outUs: 2_400_000 })
  })

  test('follow the part of the video that was chosen', () => {
    const project = made(videos(4))
    const moved = syncNestedLayers(setSlotStart(project, 'photo-2', 1_000_000))
    expect(innerOf(moved, 2)[0]?.inUs).toBe(2_970_000)
  })

  test('cover the frame with dust wherever it jumps', () => {
    const dust = made(videos(3)).overlays.at(-1)
    expect(dust?.id).toBe('film-dust')
    dust?.keyframes.forEach(({ transform: { x, y, scale } }) =>
      [x, y].forEach((center) => {
        expect(Math.abs(center - 0.5)).toBeLessThanOrEqual((scale - 1) / 2)
      })
    )
  })
})

test('comes with its song, up to the end of the video', () => {
  const project = made(videos(MAX_NESTED_VIDEOS))
  const song = templateSong(template)!
  expect(project.assets[song.id]).toEqual(song)
  expect(project.audioClips).toHaveLength(1)
  expect(project.audioClips[0]).toMatchObject({
    assetId: song.id,
    outUs: projectEndUs(project),
  })
})
