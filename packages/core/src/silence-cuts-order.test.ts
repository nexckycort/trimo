import { describe, expect, test } from 'bun:test'
import {
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import type { Clip, Project } from './project.ts'
import { removeSilences, type SilenceCutInput } from './silence-cuts.ts'
import { pickOne, seeded } from './text-block.test-support.ts'
import { projectDurationUs } from './timeline.ts'

const STEP_US = 50_000
const ids = () => {
  let next = 0
  return () => `n${++next}`
}

const randomProject = (random: () => number): Project => {
  const steps = (max: number) => Math.floor(random() * max) * STEP_US
  const project = projectWith(
    ...Array.from({ length: 1 + Math.floor(random() * 6) }, (_, at) =>
      videoAsset(`v${at}`, 10_000_000)
    )
  )
  const clips = project.clips.map((clip): Clip => {
    const inUs = steps(80)
    return {
      ...clip,
      inUs,
      outUs: inUs + STEP_US + steps(80),
      speed: pickOne([1, 1, 0.7, 1.3, 2], random),
      reversed:
        random() < 0.2
          ? { assetId: clip.assetId, inUs: 0, outUs: 10_000_000 }
          : null,
      ...(random() < 0.5 && {
        transition: { kind: 'fade', durationUs: 100_000 + steps(20) },
      }),
    }
  })
  const lengthUs = projectDurationUs({ clips }) + 500_000
  const time = () => Math.round((random() * lengthUs) / STEP_US) * STEP_US
  const items = Array.from({ length: 30 }, (_, at) => ({
    id: `i${at}`,
    startUs: time(),
  }))
  return {
    ...project,
    clips,
    texts: items.map((item) => ({
      ...textOverlay(item.id, item.startUs, item.startUs + STEP_US + steps(30)),
      wordStartsUs: [0, steps(10), steps(30)],
    })),
    overlays: items.map((item) =>
      overlayOn(item.id, 'v0', item.startUs, 1_000_000)
    ),
    markers: items.map((item) => ({ id: item.id, timeUs: item.startUs })),
    filters: items.map((item) => ({
      id: item.id,
      kind: 'warm',
      intensity: 1,
      startUs: item.startUs,
      endUs: item.startUs + STEP_US + steps(60),
    })),
  }
}

const randomSilences = (random: () => number): SilenceCutInput => ({
  paddingUs: pickOne([0, STEP_US, 100_000], random),
  silences: Object.fromEntries(
    Array.from({ length: 5 }, (_, at) => [
      `v${at}`,
      Array.from({ length: Math.floor(random() * 8) }, () => {
        const startUs = Math.floor(random() * 160) * STEP_US
        return {
          startUs,
          endUs: startUs + Math.ceil(random() * 30) * STEP_US,
        }
      }),
    ])
  ),
})

describe('removing the silences of many clips', () => {
  test('gives what cutting them one after another gives', () => {
    const random = seeded(7)
    Array.from({ length: 150 }, () => {
      const project = randomProject(random)
      const input = randomSilences(random)
      const newId = ids()

      expect(removeSilences(project, input, ids())).toEqual(
        project.clips.reduce(
          (current, clip) =>
            removeSilences(current, { ...input, clipIds: [clip.id] }, newId),
          project
        )
      )
    })
  })

  test('follows the given order when it is not the order of the timeline', () => {
    const project = projectWith(
      videoAsset('a', 6_000_000),
      videoAsset('b', 6_000_000)
    )
    const silence = [{ startUs: 2_000_000, endUs: 3_000_000 }]
    const input = { silences: { a: silence, b: silence }, paddingUs: 0 }
    const cut = (clipIds: string[]) =>
      removeSilences(project, { ...input, clipIds }, ids()).clips.map(
        (clip) => clip.id
      )

    expect(cut(['clip-a', 'clip-b'])).toEqual(['clip-a', 'n1', 'clip-b', 'n2'])
    expect(cut(['clip-b', 'missing', 'clip-a', 'clip-a'])).toEqual([
      'clip-a',
      'n2',
      'clip-b',
      'n1',
    ])
  })
})
