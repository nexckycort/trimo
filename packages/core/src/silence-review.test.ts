import { expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { DEFAULT_SILENCE_PARAMS, silenceReview } from './silence-review.ts'

const project = projectWith(
  videoAsset('a', 1_000_000),
  videoAsset('b', 1_000_000)
)
const targets = project.clips.slice(0, 1)

test('pending and failed measurements have no cut plan', () => {
  expect(
    silenceReview(project, targets, null, DEFAULT_SILENCE_PARAMS)
  ).toMatchObject({
    status: 'listening',
    plan: null,
    silent: false,
  })
  expect(
    silenceReview(project, targets, 'failed', DEFAULT_SILENCE_PARAMS)
  ).toMatchObject({
    status: 'failed',
    plan: null,
    silent: false,
  })
})

test('a missing audio track is distinct from an empty selection', () => {
  expect(
    silenceReview(project, [], new Map(), DEFAULT_SILENCE_PARAMS).silent
  ).toBe(false)
  expect(
    silenceReview(
      project,
      targets,
      new Map([['a', 'silent']]),
      DEFAULT_SILENCE_PARAMS
    )
  ).toMatchObject({
    status: 'ready',
    silent: true,
    silences: { a: [] },
    plan: { count: 0 },
  })
})

test('a measured pause is padded and restricted to the selected clips', () => {
  const energy = {
    fromUs: 0,
    toUs: 1_000_000,
    windowUs: 200_000,
    energies: [1, 0, 0, 0, 1],
  }
  const review = silenceReview(
    project,
    targets,
    new Map([
      ['a', energy],
      ['b', energy],
    ]),
    DEFAULT_SILENCE_PARAMS
  )
  expect(review.clipIds).toEqual(['clip-a'])
  expect(review.plan).toMatchObject({ count: 1, removedUs: 400_000 })
  expect(review.silent).toBe(false)
})
