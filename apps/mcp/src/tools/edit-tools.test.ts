import { expect, test } from 'bun:test'
import { batchRequest, granularSummary } from './edit-tools.ts'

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

test('invalid batch input throws synchronously', () => {
  expect(() => batchRequest(null)).toThrow()
})
