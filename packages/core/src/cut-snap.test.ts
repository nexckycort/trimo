import { describe, expect, test } from 'bun:test'
import { planCutSnaps, snapCutsToBeats } from './cut-snap.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addMarkers } from './markers.ts'
import type { Project } from './project.ts'
import { layoutClips, projectDurationUs } from './timeline.ts'

const marked = (project: Project, ...times: number[]) =>
  addMarkers(
    project,
    times.map((timeUs, index) => ({ id: `m${index}`, timeUs }))
  )

const trimmedPair = () => {
  const project = projectWith(
    videoAsset('a', 10_000_000),
    videoAsset('b', 10_000_000)
  )
  return {
    ...project,
    clips: project.clips.map((clip) => ({
      ...clip,
      inUs: 1_000_000,
      outUs: 5_000_000,
    })),
  }
}

describe('snapCutsToBeats', () => {
  test('moves the cut to a later beat and keeps the rest in place', () => {
    const project = marked(trimmedPair(), 4_100_000, 8_000_000)

    const result = snapCutsToBeats(project, 200_000)

    const [first, second] = result.clips
    expect([first?.inUs, first?.outUs]).toEqual([1_000_000, 5_100_000])
    expect([second?.inUs, second?.outUs]).toEqual([1_100_000, 5_000_000])
    expect(layoutClips(result.clips).map((clip) => clip.startUs)).toEqual([
      0, 4_100_000,
    ])
    expect(projectDurationUs(result)).toBe(projectDurationUs(project))
  })

  test('moves the cut to an earlier beat', () => {
    const result = snapCutsToBeats(marked(trimmedPair(), 3_900_000), 200_000)

    expect(layoutClips(result.clips).map((clip) => clip.startUs)).toEqual([
      0, 3_900_000,
    ])
    expect(result.clips[1]?.inUs).toBe(900_000)
    expect(projectDurationUs(result)).toBe(8_000_000)
  })

  test('keeps captions in sync', () => {
    const project: Project = {
      ...marked(trimmedPair(), 4_100_000),
      texts: [{ ...textOverlay('c', 5_000_000, 6_000_000), group: 'captions' }],
    }

    const result = snapCutsToBeats(project, 200_000)

    expect(result.texts).toEqual(project.texts)
    expect(layoutClips(result.clips)[1]).toMatchObject({
      startUs: 4_100_000,
      endUs: 8_000_000,
    })
  })

  test('ignores beats outside the tolerance', () => {
    const project = marked(trimmedPair(), 4_500_000)

    expect(snapCutsToBeats(project, 200_000)).toBe(project)
  })

  test('returns the same project without markers, cuts or a gap to close', () => {
    const single = marked(projectWith(videoAsset('a', 5_000_000)), 1_000_000)
    const pair = trimmedPair()

    expect(snapCutsToBeats(single, 200_000)).toBe(single)
    expect(snapCutsToBeats(pair, 200_000)).toBe(pair)
    const onCut = marked(pair, 4_000_000)
    expect(snapCutsToBeats(onCut, 200_000)).toBe(onCut)
  })

  test('skips a cut when a clip has no source left to roll into', () => {
    const project = projectWith(
      videoAsset('a', 4_000_000),
      videoAsset('b', 4_000_000)
    )
    const flush = marked(project, 4_100_000)

    expect(snapCutsToBeats(flush, 200_000)).toBe(flush)
  })

  test('leaves a cut with a transition alone', () => {
    const project = marked(trimmedPair(), 4_100_000)
    const withTransition: Project = {
      ...project,
      clips: project.clips.map((clip, index) =>
        index === 0
          ? { ...clip, transition: { kind: 'fade', durationUs: 500_000 } }
          : clip
      ),
    }

    expect(snapCutsToBeats(withTransition, 200_000)).toBe(withTransition)
  })

  test('uses each beat once and the nearest one for each cut', () => {
    const three = projectWith(
      videoAsset('a', 10_000_000),
      videoAsset('b', 10_000_000),
      videoAsset('c', 10_000_000)
    )
    const project = marked(
      {
        ...three,
        clips: three.clips.map((clip) => ({
          ...clip,
          inUs: 1_000_000,
          outUs: 5_000_000,
        })),
      },
      4_050_000,
      4_150_000,
      8_100_000
    )

    expect(planCutSnaps(project, 200_000)).toEqual([
      { clipId: 'clip-b', fromUs: 4_000_000, toUs: 4_050_000 },
      { clipId: 'clip-c', fromUs: 8_000_000, toUs: 8_100_000 },
    ])
  })
})
