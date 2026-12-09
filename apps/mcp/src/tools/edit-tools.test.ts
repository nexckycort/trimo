import { expect, test } from 'bun:test'
import { granularSummary } from './edit-tools.ts'

test('granular edit results omit the full editor state', () => {
  expect(
    granularSummary({
      revision: 2,
      durationUs: 1_000,
      created: [],
      unchanged: [],
      state: { project: { id: 'private' } },
    })
  ).toEqual({ revision: 2, durationUs: 1_000, created: [], unchanged: [] })
})
