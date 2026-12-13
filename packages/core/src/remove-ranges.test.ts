import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import { addFilterSegment } from './filter-segments.ts'
import {
  audioAsset,
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addMarkers } from './markers.ts'
import type { Project } from './project.ts'
import { keptSpans, removeRanges } from './remove-ranges.ts'
import { layoutClips, projectDurationUs } from './timeline.ts'

const ids = () => {
  let next = 0
  return () => `n${++next}`
}
const base = () => projectWith(videoAsset('a', 10_000_000))
const gaps = [
  { startUs: 2_000_000, endUs: 3_000_000 },
  { startUs: 5_000_000, endUs: 6_000_000 },
]
const durations = (project: Project) =>
  project.clips.map((clip) => clip.outUs - clip.inUs)

const withCaptions = (project: Project): Project => ({
  ...project,
  texts: [
    { ...textOverlay('before', 500_000, 1_500_000), group: 'captions' },
    { ...textOverlay('inside', 2_200_000, 2_800_000), group: 'captions' },
    { ...textOverlay('span', 1_500_000, 4_000_000), group: 'captions' },
    { ...textOverlay('after', 3_500_000, 4_500_000), group: 'captions' },
    { ...textOverlay('later', 7_000_000, 8_000_000), group: 'captions' },
  ],
})

describe('keptSpans', () => {
  test('merges overlapping ranges and clamps to the duration', () => {
    expect(
      keptSpans(10_000_000, [
        { startUs: 8_000_000, endUs: 12_000_000 },
        { startUs: 1_000_000, endUs: 2_000_000 },
        { startUs: 1_500_000, endUs: 3_000_000 },
      ])
    ).toEqual([
      { fromUs: 0, toUs: 1_000_000 },
      { fromUs: 3_000_000, toUs: 8_000_000 },
    ])
  })

  test('drops kept pieces shorter than the minimum clip', () => {
    expect(
      keptSpans(1_000_000, [
        { startUs: 0, endUs: 400_000 },
        { startUs: 450_000, endUs: 1_000_000 },
      ])
    ).toEqual([])
  })
})

describe('removeRanges', () => {
  test('splits the clip around the ranges and keeps the track magnetic', () => {
    const project = removeRanges(base(), 'clip-a', gaps, ids())

    expect(project.clips.map((clip) => clip.id)).toEqual(['clip-a', 'n1', 'n2'])
    expect(project.clips.map((clip) => [clip.inUs, clip.outUs])).toEqual([
      [0, 2_000_000],
      [3_000_000, 5_000_000],
      [6_000_000, 10_000_000],
    ])
    expect(
      layoutClips(project.clips).map((clip) => [clip.startUs, clip.endUs])
    ).toEqual([
      [0, 2_000_000],
      [2_000_000, 4_000_000],
      [4_000_000, 8_000_000],
    ])
    expect(projectDurationUs(project)).toBe(8_000_000)
  })

  test('returns the same project when nothing is removed', () => {
    const project = base()

    expect(removeRanges(project, 'clip-a', [], ids())).toBe(project)
    expect(
      removeRanges(
        project,
        'clip-a',
        [{ startUs: 20_000_000, endUs: 21_000_000 }],
        ids()
      )
    ).toBe(project)
    expect(removeRanges(project, 'missing', gaps, ids())).toBe(project)
  })

  test('keeps the clip when the ranges would remove all of it', () => {
    const project = base()

    expect(
      removeRanges(
        project,
        'clip-a',
        [{ startUs: 0, endUs: 10_000_000 }],
        ids()
      )
    ).toBe(project)
  })

  test('trims silence at the head and the tail without splitting', () => {
    const project = removeRanges(
      base(),
      'clip-a',
      [
        { startUs: 0, endUs: 1_000_000 },
        { startUs: 9_000_000, endUs: 10_000_000 },
      ],
      ids()
    )

    expect(project.clips).toHaveLength(1)
    expect(durations(project)).toEqual([8_000_000])
    expect(project.clips[0]).toMatchObject({
      id: 'clip-a',
      inUs: 1_000_000,
      outUs: 9_000_000,
    })
  })

  test('shifts captions that follow and shrinks the ones that span a cut', () => {
    const project = removeRanges(withCaptions(base()), 'clip-a', gaps, ids())

    const byId = Object.fromEntries(
      project.texts.map((text) => [text.id, [text.startUs, text.endUs]])
    )
    expect(byId).toEqual({
      before: [500_000, 1_500_000],
      span: [1_500_000, 3_000_000],
      after: [2_500_000, 3_500_000],
      later: [5_000_000, 6_000_000],
    })
  })

  test('moves audio, overlays, filters and markers that follow', () => {
    const music = audioAsset('m', 20_000_000)
    const two = projectWith(
      videoAsset('a', 10_000_000),
      videoAsset('b', 4_000_000)
    )
    const withLanes = addMarkers(
      addFilterSegment(
        addAudioClip(
          {
            ...two,
            overlays: [overlayOn('o', 'b', 12_000_000, 1_000_000)],
          },
          music,
          'm1',
          11_000_000
        ),
        'f',
        11_500_000,
        'warm'
      ),
      [
        { id: 'mk1', timeUs: 2_500_000 },
        { id: 'mk2', timeUs: 7_000_000 },
      ]
    )

    const project = removeRanges(withLanes, 'clip-a', gaps, ids())

    expect(project.overlays[0]?.startUs).toBe(10_000_000)
    expect(project.audioClips[0]?.startUs).toBe(9_000_000)
    expect(project.filters?.[0]!.startUs).toBe(9_500_000)
    expect(project.markers).toEqual([{ id: 'mk2', timeUs: 5_000_000 }])
  })

  test('only shifts what follows the target clip', () => {
    const project = projectWith(
      videoAsset('a', 6_000_000),
      videoAsset('b', 6_000_000)
    )
    const withText: Project = {
      ...project,
      texts: [
        textOverlay('first', 1_000_000, 2_000_000),
        textOverlay('second', 7_000_000, 8_000_000),
      ],
    }

    const result = removeRanges(
      withText,
      'clip-b',
      [{ startUs: 8_000_000, endUs: 9_000_000 }],
      ids()
    )

    expect(result.texts.map((text) => text.startUs)).toEqual([
      1_000_000, 7_000_000,
    ])
    expect(projectDurationUs(result)).toBe(11_000_000)
  })

  test('shifts the following clips when the target is not last', () => {
    const project = projectWith(
      videoAsset('a', 6_000_000),
      videoAsset('b', 6_000_000)
    )
    const result = removeRanges(
      project,
      'clip-a',
      [{ startUs: 2_000_000, endUs: 3_000_000 }],
      ids()
    )

    expect(
      layoutClips(result.clips).map((clip) => [clip.id, clip.startUs])
    ).toEqual([
      ['clip-a', 0],
      ['n1', 2_000_000],
      ['clip-b', 5_000_000],
    ])
  })

  test('divides the removed time by the clip speed', () => {
    const project = base()
    const fast: Project = {
      ...project,
      clips: project.clips.map((clip) => ({ ...clip, speed: 2 })),
    }

    const result = removeRanges(
      fast,
      'clip-a',
      [{ startUs: 1_000_000, endUs: 2_000_000 }],
      ids()
    )

    expect(result.clips.map((clip) => [clip.inUs, clip.outUs])).toEqual([
      [0, 2_000_000],
      [4_000_000, 10_000_000],
    ])
    expect(projectDurationUs(result)).toBe(4_000_000)
  })

  test('cuts a reversed clip from the right end of its source', () => {
    const project = base()
    const reversed: Project = {
      ...project,
      clips: project.clips.map((clip) => ({
        ...clip,
        reversed: { assetId: 'a', inUs: 0, outUs: 10_000_000 },
      })),
    }

    const result = removeRanges(
      reversed,
      'clip-a',
      [{ startUs: 1_000_000, endUs: 2_000_000 }],
      ids()
    )

    expect(
      result.clips.map((clip) => [clip.id, clip.inUs, clip.outUs])
    ).toEqual([
      ['clip-a', 9_000_000, 10_000_000],
      ['n1', 0, 8_000_000],
    ])
  })

  test('keeps fades, animation and the transition on the outer pieces', () => {
    const project = projectWith(
      videoAsset('a', 10_000_000),
      videoAsset('b', 10_000_000)
    )
    const decorated: Project = {
      ...project,
      clips: project.clips.map((clip) =>
        clip.id === 'clip-a'
          ? {
              ...clip,
              fadeInUs: 300_000,
              fadeOutUs: 400_000,
              transition: { kind: 'fade', durationUs: 500_000 },
              animIn: { kind: 'fade', durationUs: 200_000 },
              animOut: { kind: 'fade', durationUs: 200_000 },
              keyframes: [
                {
                  offsetUs: 6_000_000,
                  transform: clip.transform,
                  easing: 'linear',
                },
              ],
            }
          : clip
      ),
    }

    const [head, tail] = removeRanges(
      decorated,
      'clip-a',
      [{ startUs: 2_000_000, endUs: 3_000_000 }],
      ids()
    ).clips

    expect(head).toMatchObject({
      fadeInUs: 300_000,
      fadeOutUs: 0,
      transition: null,
      animOut: null,
    })
    expect(head?.animIn).toEqual({ kind: 'fade', durationUs: 200_000 })
    expect(tail).toMatchObject({
      fadeInUs: 0,
      fadeOutUs: 400_000,
      animIn: null,
    })
    expect(tail?.transition).toEqual({ kind: 'fade', durationUs: 500_000 })
    expect(tail?.keyframes.map((keyframe) => keyframe.offsetUs)).toEqual([
      3_000_000,
    ])
  })

  test('does not touch the original project', () => {
    const project = base()
    const clips = project.clips

    removeRanges(project, 'clip-a', gaps, ids())

    expect(project.clips).toBe(clips)
  })
})
