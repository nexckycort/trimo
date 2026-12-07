import { describe, expect, test } from 'bun:test'
import {
  duplicateClip,
  insertFreezeFrame,
  setClipSpeed,
} from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { MAX_TRANSITION_US } from './project.ts'
import {
  clipAtTime,
  deleteClip,
  layoutClips,
  MIN_TRANSITION_US,
  moveClip,
  projectDurationUs,
  splitClip,
  trimClip,
} from './timeline.ts'
import {
  canTransition,
  DEFAULT_TRANSITION_US,
  effectiveTransitionUs,
  setTransition,
  setTransitionForAll,
  TRANSITION_KINDS,
} from './transitions.ts'

const dissolve = {
  kind: 'dissolve' as const,
  durationUs: DEFAULT_TRANSITION_US,
}

const threeClips = () =>
  projectWith(
    videoAsset('a', 4_000_000),
    videoAsset('b', 4_000_000),
    videoAsset('c', 4_000_000)
  )

const fiveSecondPair = () =>
  setTransition(
    projectWith(videoAsset('a', 5_000_000), videoAsset('b', 5_000_000)),
    'clip-a',
    { kind: 'dissolve', durationUs: 1_000_000 }
  )

const spans = (project: ReturnType<typeof projectWith>) =>
  layoutClips(project.clips).map((clip) => [clip.startUs, clip.endUs])

describe('layoutClips with transitions', () => {
  test('overlaps the two clips of a transition by its duration', () => {
    const project = setTransition(threeClips(), 'clip-a', dissolve)

    expect(spans(project)).toEqual([
      [0, 4_000_000],
      [3_500_000, 7_500_000],
      [7_500_000, 11_500_000],
    ])
    expect(projectDurationUs(project)).toBe(11_500_000)
  })

  test('shortens the project by the sum of every transition', () => {
    const project = setTransitionForAll(threeClips(), dissolve)

    expect(projectDurationUs(project)).toBe(12_000_000 - 2 * 500_000)
    expect(layoutClips(project.clips).at(-1)?.endUs).toBe(11_000_000)
  })

  test('ignores a transition on the last clip', () => {
    const project = setTransition(
      projectWith(videoAsset('a', 4_000_000)),
      'clip-a',
      dissolve
    )

    expect(project.clips[0]?.transition).toBeUndefined()
    expect(projectDurationUs(project)).toBe(4_000_000)
  })

  test('the clip under the playhead in an overlap is the outgoing one', () => {
    const project = setTransition(threeClips(), 'clip-a', dissolve)

    expect(clipAtTime(project, 3_700_000)?.id).toBe('clip-a')
    expect(clipAtTime(project, 4_000_000)?.id).toBe('clip-b')
  })
})

describe('setTransition', () => {
  test('clamps to half of the shorter neighbour', () => {
    const project = setTransition(
      projectWith(videoAsset('a', 4_000_000), videoAsset('b', 600_000)),
      'clip-a',
      { kind: 'wipe', durationUs: 1_500_000 }
    )

    expect(project.clips[0]?.transition).toEqual({
      kind: 'wipe',
      durationUs: 300_000,
    })
  })

  test('keeps the duration between the minimum and the maximum', () => {
    const long = projectWith(
      videoAsset('a', 10_000_000),
      videoAsset('b', 10_000_000)
    )

    expect(
      setTransition(long, 'clip-a', { kind: 'fade', durationUs: 9_000_000 })
        .clips[0]?.transition?.durationUs
    ).toBe(MAX_TRANSITION_US)
    expect(
      setTransition(long, 'clip-a', { kind: 'fade', durationUs: 10 }).clips[0]
        ?.transition?.durationUs
    ).toBe(MIN_TRANSITION_US)
  })

  test('refuses a cut whose neighbour is too short', () => {
    const project = projectWith(
      videoAsset('a', 4_000_000),
      videoAsset('b', 150_000)
    )

    expect(canTransition(project, 'clip-a')).toBe(false)
    expect(setTransition(project, 'clip-a', dissolve)).toBe(project)
  })

  test('returns the same project when nothing changes', () => {
    const project = setTransition(threeClips(), 'clip-a', dissolve)

    expect(setTransition(project, 'clip-a', dissolve)).toBe(project)
    expect(setTransition(threeClips(), 'clip-a', null).clips).toEqual(
      threeClips().clips
    )
  })

  test('none removes the transition', () => {
    const project = setTransition(
      setTransition(threeClips(), 'clip-a', dissolve),
      'clip-a',
      null
    )

    expect(project.clips[0]?.transition).toBeNull()
    expect(projectDurationUs(project)).toBe(12_000_000)
  })
})

describe('setTransitionForAll', () => {
  test('puts the transition on every cut and skips the last clip', () => {
    const project = setTransitionForAll(threeClips(), dissolve)

    expect(project.clips.map((clip) => clip.transition)).toEqual([
      dissolve,
      dissolve,
      undefined,
    ])
  })

  test('clears every transition', () => {
    const project = setTransitionForAll(
      setTransitionForAll(threeClips(), dissolve),
      null
    )

    expect(projectDurationUs(project)).toBe(12_000_000)
    expect(setTransitionForAll(project, null)).toBe(project)
  })
})

describe('editing clips with transitions', () => {
  test('a trim that shortens a neighbour shrinks the transition to fit', () => {
    const project = trimClip(
      setTransition(threeClips(), 'clip-a', {
        kind: 'dissolve',
        durationUs: 1_500_000,
      }),
      'clip-b',
      'end',
      -2_000_000
    )

    expect(effectiveTransitionUs(project, 'clip-a')).toBe(1_000_000)
    expect(project.clips[0]?.transition?.durationUs).toBe(1_500_000)
  })

  test('a trim that makes a neighbour too short drops the overlap', () => {
    const project = trimClip(
      setTransition(threeClips(), 'clip-a', dissolve),
      'clip-b',
      'end',
      -3_850_000
    )

    expect(effectiveTransitionUs(project, 'clip-a')).toBe(0)
    expect(layoutClips(project.clips)[1]?.startUs).toBe(4_000_000)
  })

  test('speeding up a neighbour clamps the transition', () => {
    const project = setClipSpeed(
      setTransition(threeClips(), 'clip-a', {
        kind: 'zoomIn',
        durationUs: 1_500_000,
      }),
      'clip-b',
      2
    )

    expect(effectiveTransitionUs(project, 'clip-a')).toBe(1_000_000)
  })

  test('splitting keeps the outgoing transition on the tail only', () => {
    const project = splitClip(
      setTransition(threeClips(), 'clip-a', dissolve),
      2_000_000,
      'clip-a2'
    )

    expect(project.clips.map((clip) => clip.transition)).toEqual([
      null,
      dissolve,
      undefined,
      undefined,
    ])
    expect(projectDurationUs(project)).toBe(11_500_000)
  })

  test('a split inside a transition is refused', () => {
    const project = fiveSecondPair()

    expect(projectDurationUs(project)).toBe(9_000_000)
    expect(splitClip(project, 4_500_000, 'x')).toBe(project)
    expect(splitClip(project, 4_000_000, 'x')).toBe(project)
  })

  test('a split that would shorten a transition is refused', () => {
    const project = fiveSecondPair()

    expect(splitClip(project, 5_150_000, 'x')).toBe(project)
    expect(splitClip(project, 3_500_000, 'x')).toBe(project)
  })

  test('a split clear of the transitions keeps the length and the frames', () => {
    const project = fiveSecondPair()

    const head = splitClip(project, 2_000_000, 'x')
    const tail = splitClip(project, 6_500_000, 'y')

    expect(projectDurationUs(head)).toBe(9_000_000)
    expect(projectDurationUs(tail)).toBe(9_000_000)
    expect(clipAtTime(tail, 6_500_000)).toMatchObject({
      id: 'y',
      startUs: 6_500_000,
      inUs: 2_500_000,
    })
    expect(spans(tail)).toEqual([
      [0, 5_000_000],
      [4_000_000, 6_500_000],
      [6_500_000, 9_000_000],
    ])
  })

  test('deleting a clip removes the transitions into and out of it', () => {
    const project = deleteClip(
      setTransitionForAll(threeClips(), dissolve),
      'clip-b'
    )

    expect(project.clips.map((clip) => clip.transition)).toEqual([
      null,
      undefined,
    ])
    expect(projectDurationUs(project)).toBe(8_000_000)
  })

  test('reordering keeps the transition on its clip', () => {
    const project = moveClip(
      setTransition(threeClips(), 'clip-a', dissolve),
      'clip-a',
      1
    )

    expect(project.clips.map((clip) => clip.id)).toEqual([
      'clip-b',
      'clip-a',
      'clip-c',
    ])
    expect(project.clips[1]?.transition).toEqual(dissolve)
    expect(spans(project)[2]).toEqual([7_500_000, 11_500_000])
  })

  test('moving a clip to its own index returns the same project', () => {
    const project = threeClips()

    expect(moveClip(project, 'clip-b', 1)).toBe(project)
  })

  test('a duplicate carries the transition of its original', () => {
    const project = duplicateClip(
      setTransition(threeClips(), 'clip-a', dissolve),
      'clip-a',
      'copy'
    )

    expect(project.clips[1]?.transition).toEqual(dissolve)
  })

  test('a freeze frame never starts a transition', () => {
    const project = insertFreezeFrame(
      setTransition(threeClips(), 'clip-a', dissolve),
      2_000_000,
      imageAsset('still'),
      { clipId: 'freeze', splitId: 'tail' }
    )

    expect(
      project.clips.map((clip) => [clip.id, clip.transition?.kind ?? null])
    ).toEqual([
      ['clip-a', null],
      ['freeze', null],
      ['tail', 'dissolve'],
      ['clip-b', null],
      ['clip-c', null],
    ])
  })
})

describe('toEngineTimeline with transitions', () => {
  test('starts the incoming segment inside the outgoing one', () => {
    const timeline = toEngineTimeline(
      setTransition(threeClips(), 'clip-b', {
        kind: 'slideLeft',
        durationUs: 800_000,
      })
    )

    expect(
      timeline.segments.map((segment) => [segment.startUs, segment.transition])
    ).toEqual([
      [0, null],
      [4_000_000, { kind: 'slideLeft', durationUs: 800_000 }],
      [7_200_000, null],
    ])
    expect(timeline.durationUs).toBe(11_200_000)
  })

  test('sends the clamped duration the clips can fit', () => {
    const project = trimClip(
      setTransition(threeClips(), 'clip-a', {
        kind: 'blur',
        durationUs: 1_500_000,
      }),
      'clip-a',
      'start',
      2_000_000
    )

    expect(toEngineTimeline(project).segments[0]?.transition).toEqual({
      kind: 'blur',
      durationUs: 1_000_000,
    })
  })

  test('sends no transition from a clip moved to the end', () => {
    const project = moveClip(
      setTransition(threeClips(), 'clip-a', dissolve),
      'clip-a',
      2
    )

    expect(
      toEngineTimeline(project).segments.map((segment) => segment.transition)
    ).toEqual([null, null, null])
    expect(toEngineTimeline(project).durationUs).toBe(12_000_000)
  })
})

describe('transition kinds', () => {
  test('every kind is saved and opened again with the project', () => {
    TRANSITION_KINDS.forEach((kind) => {
      const project = setTransition(threeClips(), 'clip-a', {
        kind,
        durationUs: 800_000,
      })

      expect(decodeProject(encodeProject(project))).toEqual({
        _tag: 'Ok',
        project,
        migratedFrom: null,
      })
    })
  })
})
