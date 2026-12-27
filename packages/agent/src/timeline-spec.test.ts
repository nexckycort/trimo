import { expect, test } from 'bun:test'
import { NEUTRAL_ADJUSTMENTS } from '@trimo/core'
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
  expect(
    decodeTimelineSpec({ clips: [{ id: 'clip', startUs: -1 }] })._tag
  ).toBe('Failure')
  expect(decodeTimelineSpec({ clips: [{ id: 'clip', startUs: 0 }] })._tag).toBe(
    'Success'
  )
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

test('decodes previously omitted clip, overlay and text styling fields', () => {
  const spec = {
    clips: [{ id: 'clip', adjust: NEUTRAL_ADJUSTMENTS }],
    overlays: [
      {
        id: 'overlay',
        blend: 'screen',
        chroma: {
          color: '#00ff00',
          similarity: 0.4,
          smoothness: 0.2,
          spill: 0.1,
        },
        mask: { shape: 'circle', feather: 0.2, invert: true },
        adjust: NEUTRAL_ADJUSTMENTS,
      },
    ],
    texts: [
      {
        text: 'Title',
        startUs: 0,
        background: true,
        stroke: { color: '#000000', width: 0.2 },
        shadow: true,
        animIn: { kind: 'fade', durationUs: 250_000 },
        animOut: { kind: 'slideUp', durationUs: 300_000 },
      },
    ],
  } as const
  const decoded = decodeTimelineSpec(spec)
  expect(decoded._tag === 'Success' && decoded.success).toEqual(spec)
})
