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

test('optional timeline fields reject null while nullable fields accept it', () => {
  expect(
    decodeTimelineSpec({
      clips: [{ media: { assetId: 'asset' }, id: null }],
    })._tag
  ).toBe('Failure')
  expect(
    decodeTimelineSpec({
      clips: [{ media: { assetId: 'asset' }, transition: null }],
    })._tag
  ).toBe('Success')
})

test('requires media when clip, overlay, or audio ids are absent', () => {
  expect(decodeTimelineSpec({ clips: [{}] })._tag).toBe('Failure')
  expect(decodeTimelineSpec({ clips: [], overlays: [{}] })._tag).toBe('Failure')
  expect(decodeTimelineSpec({ clips: [], audio: [{}] })._tag).toBe('Failure')
})
