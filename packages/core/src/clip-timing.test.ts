import { describe, expect, test } from 'bun:test'
import {
  canReverse,
  duplicateClip,
  insertFreezeFrame,
  MAX_REVERSE_US,
  replaceClipMedia,
  reverseClip,
  setClipSpeed,
  unreverseClip,
} from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import { estimateExportBytes, defaultExportSettings } from './export.ts'
import { setClipFades } from './fades.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import type { Project } from './project.ts'
import { setClipStabilization } from './stabilize.ts'
import {
  IMAGE_CLIP_US,
  layoutClips,
  MIN_CLIP_US,
  projectDurationUs,
  pruneAssets,
  sourceTimeUs,
  splitClip,
  trimClip,
  trimRangeUs,
} from './timeline.ts'

const twoClips = () =>
  projectWith(videoAsset('a', 4_000_000), videoAsset('b', 2_000_000))

const reversedAsset = (id: string, durationUs: number) => ({
  ...videoAsset(id, durationUs),
  uri: `file:///media/${id}.mp4`,
})

const reversedA = (project: Project) =>
  reverseClip(project, 'clip-a', reversedAsset('a-rev', 4_000_000), {
    inUs: 0,
    outUs: 4_000_000,
  })

const clipA = (project: Project) =>
  project.clips.find((clip) => clip.id === 'clip-a')!

describe('setClipSpeed', () => {
  test('a faster clip takes less time on the timeline', () => {
    const project = setClipSpeed(twoClips(), 'clip-a', 2)

    expect(projectDurationUs(project)).toBe(4_000_000)
    expect(layoutClips(project.clips)[1]?.startUs).toBe(2_000_000)
  })

  test('a slower clip takes more time on the timeline', () => {
    const project = setClipSpeed(twoClips(), 'clip-a', 0.5)

    expect(projectDurationUs(project)).toBe(10_000_000)
  })

  test('speed is clamped between 0.1x and 10x', () => {
    expect(clipA(setClipSpeed(twoClips(), 'clip-a', 50)).speed).toBe(10)
    expect(clipA(setClipSpeed(twoClips(), 'clip-a', 0.01)).speed).toBe(0.1)
  })

  test('speed never makes a clip shorter than the minimum', () => {
    const project = setClipSpeed(
      projectWith(videoAsset('a', 500_000)),
      'clip-a',
      10
    )

    expect(clipA(project).speed).toBe(5)
    expect(projectDurationUs(project)).toBe(MIN_CLIP_US)
  })

  test('the same speed returns the same project', () => {
    const project = twoClips()

    expect(setClipSpeed(project, 'clip-a', 1)).toBe(project)
  })

  test('images keep their speed', () => {
    const project = projectWith(imageAsset('img'))

    expect(setClipSpeed(project, 'clip-img', 2)).toBe(project)
  })
})

describe('speed and the timeline', () => {
  test('a split maps the cut through the speed', () => {
    const project = splitClip(
      setClipSpeed(twoClips(), 'clip-a', 2),
      1_000_000,
      'tail'
    )

    expect(project.clips.slice(0, 2).map((c) => [c.inUs, c.outUs])).toEqual([
      [0, 2_000_000],
      [2_000_000, 4_000_000],
    ])
    expect(projectDurationUs(project)).toBe(4_000_000)
  })

  test('trim ranges are in timeline time', () => {
    const clip = clipA(setClipSpeed(twoClips(), 'clip-a', 2))

    expect(trimRangeUs(clip, videoAsset('a', 4_000_000), 'start')).toEqual({
      minUs: -0,
      maxUs: 2_000_000 - MIN_CLIP_US,
    })
  })

  test('trimming moves the source edge by the delta times the speed', () => {
    const project = trimClip(
      setClipSpeed(twoClips(), 'clip-a', 2),
      'clip-a',
      'start',
      500_000
    )

    expect(clipA(project).inUs).toBe(1_000_000)
    expect(projectDurationUs(project)).toBe(3_500_000)
  })

  test('a trim that changes nothing returns the same project', () => {
    const project = twoClips()

    expect(trimClip(project, 'clip-a', 'end', 1_000_000)).toBe(project)
  })

  test('source time follows the speed', () => {
    const clip = clipA(setClipSpeed(twoClips(), 'clip-a', 2))

    expect(sourceTimeUs(clip, 500_000)).toBe(1_000_000)
  })

  test('the engine gets the speed and timeline positions', () => {
    const timeline = toEngineTimeline(setClipSpeed(twoClips(), 'clip-a', 2))

    expect(timeline.durationUs).toBe(4_000_000)
    expect(timeline.segments.map((s) => [s.startUs, s.speed])).toEqual([
      [0, 2],
      [2_000_000, 1],
    ])
  })

  test('the export estimate follows the timeline duration', () => {
    const project = twoClips()
    const settings = defaultExportSettings(project)

    expect(
      estimateExportBytes(setClipSpeed(project, 'clip-a', 2), settings)
    ).toBe(Math.round(estimateExportBytes(project, settings) * (4 / 6)))
  })
})

describe('reverseClip', () => {
  test('points the clip at the reversed media', () => {
    const project = reversedA(twoClips())

    expect(clipA(project).reversed).toEqual({
      assetId: 'a-rev',
      inUs: 0,
      outUs: 4_000_000,
    })
    expect(project.assets['a-rev']?.uri).toBe('file:///media/a-rev.mp4')
  })

  test('the engine plays the mirrored range of the reversed file', () => {
    const trimmed = trimClip(
      trimClip(reversedA(twoClips()), 'clip-a', 'start', 1_000_000),
      'clip-a',
      'end',
      -500_000
    )

    expect(clipA(trimmed)).toMatchObject({ inUs: 500_000, outUs: 3_000_000 })
    expect(toEngineTimeline(trimmed).segments[0]).toMatchObject({
      uri: 'file:///media/a-rev.mp4',
      inUs: 1_000_000,
      outUs: 3_500_000,
    })
  })

  test('a reversed clip cannot be trimmed past its reversed range', () => {
    const clip = clipA(reversedA(twoClips()))

    expect(trimRangeUs(clip, videoAsset('a', 10_000_000), 'end').maxUs).toBe(0)
  })

  test('splitting a reversed clip keeps the later source first', () => {
    const project = splitClip(reversedA(twoClips()), 1_000_000, 'tail')

    expect(project.clips.slice(0, 2).map((c) => [c.inUs, c.outUs])).toEqual([
      [3_000_000, 4_000_000],
      [0, 3_000_000],
    ])
  })

  test('source time runs backwards', () => {
    expect(sourceTimeUs(clipA(reversedA(twoClips())), 1_000_000)).toBe(
      3_000_000
    )
  })

  test('a range that does not cover the clip is refused', () => {
    const project = twoClips()

    expect(
      reverseClip(project, 'clip-a', reversedAsset('r', 1_000_000), {
        inUs: 0,
        outUs: 1_000_000,
      })
    ).toBe(project)
  })

  test('unreversing keeps the cached asset until it is pruned', () => {
    const project = unreverseClip(reversedA(twoClips()), 'clip-a')

    expect(clipA(project).reversed).toBeNull()
    expect(project.assets['a-rev']).toBeDefined()
    expect(pruneAssets(project).assets['a-rev']).toBeUndefined()
  })

  test('pruning keeps a reversed asset in use', () => {
    expect(pruneAssets(reversedA(twoClips())).assets['a-rev']).toBeDefined()
  })

  test('only video clips up to the limit can be reversed', () => {
    const long = projectWith(videoAsset('a', MAX_REVERSE_US + 1))
    const photo = projectWith(imageAsset('img'))

    expect(canReverse(twoClips(), clipA(twoClips()))).toBe(true)
    expect(canReverse(long, clipA(long))).toBe(false)
    expect(
      canReverse(
        photo,
        photo.clips.find((clip) => clip.id === 'clip-img')!
      )
    ).toBe(false)
  })
})

describe('duplicateClip', () => {
  test('inserts a copy right after the clip', () => {
    const project = duplicateClip(
      setClipSpeed(twoClips(), 'clip-a', 2),
      'clip-a',
      'copy'
    )

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-a',
      'copy',
      'clip-b',
    ])
    expect(project.clips[1]?.speed).toBe(2)
  })

  test('an unknown clip changes nothing', () => {
    const project = twoClips()

    expect(duplicateClip(project, 'nope', 'copy')).toBe(project)
  })
})

describe('replaceClipMedia', () => {
  test('keeps the timeline duration, speed and filter', () => {
    const base = setClipSpeed(twoClips(), 'clip-a', 2)
    const project = replaceClipMedia(
      { ...base, clips: base.clips.map((c) => ({ ...c, filter: 'mono' })) },
      'clip-a',
      videoAsset('c', 10_000_000)
    )

    expect(clipA(project)).toMatchObject({
      assetId: 'c',
      inUs: 0,
      outUs: 4_000_000,
      speed: 2,
      filter: 'mono',
    })
    expect(projectDurationUs(project)).toBe(4_000_000)
  })

  test('drops the stabilization so replacing never starts an analysis', () => {
    const project = replaceClipMedia(
      setClipStabilization(twoClips(), 'clip-a', 0.6),
      'clip-a',
      videoAsset('c', 10_000_000)
    )

    expect(clipA(project).stabilize).toBe(null)
  })

  test('clamps to a shorter source', () => {
    const project = replaceClipMedia(
      reversedA(twoClips()),
      'clip-a',
      videoAsset('c', 1_000_000)
    )

    expect(clipA(project)).toMatchObject({ outUs: 1_000_000, reversed: null })
  })

  test('a photo fills the same duration', () => {
    const project = replaceClipMedia(twoClips(), 'clip-a', imageAsset('img'))

    expect(clipA(project)).toMatchObject({ assetId: 'img', outUs: 4_000_000 })
  })

  test('a photo over a sped-up clip plays at normal speed for the same time', () => {
    const project = replaceClipMedia(
      setClipSpeed(twoClips(), 'clip-a', 2),
      'clip-a',
      imageAsset('img')
    )

    expect(clipA(project)).toMatchObject({ outUs: 2_000_000, speed: 1 })
    expect(projectDurationUs(project)).toBe(4_000_000)
  })

  test('a source shorter than the minimum is refused', () => {
    const project = twoClips()

    expect(replaceClipMedia(project, 'clip-a', videoAsset('c', 50_000))).toBe(
      project
    )
  })
})

describe('insertFreezeFrame', () => {
  const still = imageAsset('still')
  const ids = { clipId: 'freeze', splitId: 'tail' }

  test('splits at the playhead and inserts a 3 s still', () => {
    const project = insertFreezeFrame(twoClips(), 1_000_000, still, ids)

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-a',
      'freeze',
      'tail',
      'clip-b',
    ])
    expect(project.clips[1]).toMatchObject({
      assetId: 'still',
      inUs: 0,
      outUs: IMAGE_CLIP_US,
      speed: 1,
    })
    expect(project.assets.still).toBe(still)
    expect(projectDurationUs(project)).toBe(6_000_000 + IMAGE_CLIP_US)
  })

  test('the still has no fades of its own', () => {
    const faded = setClipFades(twoClips(), 'clip-a', {
      fadeInUs: 500_000,
      fadeOutUs: 500_000,
    })

    const project = insertFreezeFrame(faded, 1_000_000, still, ids)

    expect(project.clips[1]).toMatchObject({ fadeInUs: 0, fadeOutUs: 0 })
  })

  test('at a clip boundary it inserts without splitting', () => {
    const project = insertFreezeFrame(twoClips(), 4_000_000, still, ids)

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-a',
      'freeze',
      'clip-b',
    ])
  })

  test('an empty project changes nothing', () => {
    const project = projectWith()

    expect(insertFreezeFrame(project, 0, still, ids)).toBe(project)
  })
})
