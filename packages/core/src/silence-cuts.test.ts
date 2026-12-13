import { describe, expect, test } from 'bun:test'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import type { Project } from './project.ts'
import {
  removeSilences,
  silencePlan,
  silenceRanges,
  silenceWindows,
} from './silence-cuts.ts'
import { layoutClips, projectDurationUs } from './timeline.ts'

const ids = () => {
  let next = 0
  return () => `n${++next}`
}
const firstPlaced = (clips: Project['clips']) => {
  const [first] = layoutClips(clips)
  if (!first) throw new Error('No clip')
  return first
}
const silences = [
  { startUs: 2_000_000, endUs: 3_000_000 },
  { startUs: 5_000_000, endUs: 6_000_000 },
]

describe('silenceRanges', () => {
  const placed = firstPlaced(projectWith(videoAsset('a', 10_000_000)).clips)

  test('keeps padding next to speech', () => {
    expect(silenceRanges(placed, silences, 200_000)).toEqual([
      { startUs: 2_200_000, endUs: 2_800_000 },
      { startUs: 5_200_000, endUs: 5_800_000 },
    ])
  })

  test('does not pad the edge of the clip', () => {
    expect(
      silenceRanges(
        placed,
        [
          { startUs: 0, endUs: 1_000_000 },
          { startUs: 9_000_000, endUs: 10_000_000 },
        ],
        200_000
      )
    ).toEqual([
      { startUs: 0, endUs: 800_000 },
      { startUs: 9_200_000, endUs: 10_000_000 },
    ])
  })

  test('ignores silences the padding swallows', () => {
    expect(
      silenceRanges(placed, [{ startUs: 2_000_000, endUs: 2_300_000 }], 200_000)
    ).toEqual([])
  })

  test('clamps to the trimmed source window and maps to the timeline', () => {
    const trimmed = firstPlaced(
      projectWith(videoAsset('a', 10_000_000)).clips.map((clip) => ({
        ...clip,
        inUs: 1_000_000,
        outUs: 7_000_000,
      }))
    )

    expect(
      silenceRanges(
        trimmed,
        [
          { startUs: 0, endUs: 2_000_000 },
          { startUs: 6_000_000, endUs: 9_000_000 },
        ],
        0
      )
    ).toEqual([
      { startUs: 0, endUs: 1_000_000 },
      { startUs: 5_000_000, endUs: 6_000_000 },
    ])
  })

  test('maps a reversed clip from its far end', () => {
    const reversed = firstPlaced(
      projectWith(videoAsset('a', 10_000_000)).clips.map((clip) => ({
        ...clip,
        reversed: { assetId: 'a', inUs: 0, outUs: 10_000_000 },
      }))
    )

    expect(
      silenceRanges(reversed, [{ startUs: 0, endUs: 2_000_000 }], 0)
    ).toEqual([{ startUs: 8_000_000, endUs: 10_000_000 }])
  })
})

describe('removeSilences', () => {
  const two = projectWith(
    videoAsset('a', 10_000_000),
    videoAsset('b', 6_000_000)
  )
  const withCaption: Project = {
    ...two,
    texts: [
      { ...textOverlay('late', 12_000_000, 13_000_000), group: 'captions' },
    ],
  }

  test('cuts every clip and moves the captions with the picture', () => {
    const project = removeSilences(
      withCaption,
      {
        silences: {
          a: silences,
          b: [{ startUs: 1_000_000, endUs: 2_000_000 }],
        },
        paddingUs: 0,
      },
      ids()
    )

    expect(project.clips).toHaveLength(5)
    expect(projectDurationUs(project)).toBe(13_000_000)
    expect(project.texts[0]).toMatchObject({
      startUs: 9_000_000,
      endUs: 10_000_000,
    })
  })

  test('cuts only the chosen clips', () => {
    const project = removeSilences(
      withCaption,
      {
        silences: { a: silences, b: silences },
        paddingUs: 0,
        clipIds: ['clip-b'],
      },
      ids()
    )

    expect(project.clips.filter((clip) => clip.assetId === 'a')).toHaveLength(1)
    expect(projectDurationUs(project)).toBe(14_000_000)
  })

  test('returns the same project without silences', () => {
    expect(
      removeSilences(withCaption, { silences: {}, paddingUs: 0 }, ids())
    ).toBe(withCaption)
    expect(
      removeSilences(withCaption, { silences: { a: [] }, paddingUs: 0 }, ids())
    ).toBe(withCaption)
  })

  test('plans the count and the removed time', () => {
    expect(
      silencePlan(two, {
        silences: {
          a: silences,
          b: [{ startUs: 1_000_000, endUs: 1_500_000 }],
        },
        paddingUs: 0,
      })
    ).toEqual({ count: 3, removedUs: 2_500_000 })
    expect(silencePlan(two, { silences: {}, paddingUs: 0 })).toEqual({
      count: 0,
      removedUs: 0,
    })
  })

  test('plan matches what is removed', () => {
    const input = { silences: { a: silences, b: silences }, paddingUs: 100_000 }

    expect(
      projectDurationUs(two) -
        projectDurationUs(removeSilences(two, input, ids()))
    ).toBe(silencePlan(two, input).removedUs)
  })
})

test('silence windows join the clips of one source', () => {
  const project = projectWith(
    videoAsset('a', 10_000_000),
    videoAsset('b', 5_000_000),
    videoAsset('a', 10_000_000)
  )
  const clips = project.clips.map((clip, index) =>
    index === 0
      ? { ...clip, inUs: 2_000_000, outUs: 4_000_000 }
      : index === 2
        ? { ...clip, id: 'third', inUs: 6_000_000, outUs: 9_000_000 }
        : clip
  )

  expect(silenceWindows(clips)).toEqual([
    { assetId: 'a', fromUs: 2_000_000, toUs: 9_000_000 },
    { assetId: 'b', fromUs: 0, toUs: 5_000_000 },
  ])
})
