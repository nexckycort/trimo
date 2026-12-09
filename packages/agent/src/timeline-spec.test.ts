import { expect, test } from 'bun:test'
import { decodeTimelineSpec } from './timeline-spec.ts'

test('decodes a declarative timeline with optional lanes', () => {
  expect(
    decodeTimelineSpec({
      canvas: { ratio: '9:16' },
      mainTrackMuted: true,
      clips: [{ id: 'clip', speed: 1.5, transition: null }],
      overlays: [],
      texts: [],
    })._tag
  ).toBe('Success')
})

test('rejects a timeline without clips or with invalid time values', () => {
  expect(decodeTimelineSpec({})._tag).toBe('Failure')
  expect(decodeTimelineSpec({ clips: [{ startUs: -1 }] })._tag).toBe('Failure')
})
