import { expect, test } from 'bun:test'
import {
  normalizeTimes,
  readableTimeUs,
  withReadableTimeSchema,
} from './readable-time.js'

test('converts units, clock time, frame counts and frame timecode', () => {
  expect(readableTimeUs('1h2m3.5s')).toBe(3_723_500_000)
  expect(readableTimeUs('-250ms')).toBe(-250_000)
  expect(readableTimeUs('00:02:03.250')).toBe(123_250_000)
  expect(readableTimeUs('1f@24')).toBe(41_667)
  expect(readableTimeUs('00:00:02:12@24')).toBe(2_500_000)
  expect(() => readableTimeUs('00:00:02:24@24')).toThrow()
  expect(() => readableTimeUs('1:99')).toThrow()
  expect(() => readableTimeUs('100000000000s')).toThrow()
})

test('resolves anchors and frame rate from one snapshot and pins the edit revision', async () => {
  const commands: string[] = []
  const input = {
    edits: [
      {
        startUs: 'playhead-250ms',
        endUs: 'cut:1',
        sourceStartUs: '2.5s',
        text: '2s',
      },
      { startUs: 'beat:2', endUs: 'end', fadeInUs: '15f' },
      { op: 'set_markers', add: ['1.2s', 123] },
    ],
  }
  const state = {
    revision: 7,
    playheadUs: 1_000_000,
    project: {
      durationUs: 5_000_000,
      canvas: { fps: 30 },
      clips: [{ startUs: 0 }, { startUs: 2_000_000 }],
      markers: [4_000_000, 3_000_000],
    },
  }
  const session = {
    call: async (command: string) => {
      commands.push(command)
      return state
    },
  }
  expect(
    await normalizeTimes(input, session, new AbortController().signal)
  ).toEqual({
    ifRevision: 7,
    edits: [
      {
        startUs: 750_000,
        endUs: 2_000_000,
        sourceStartUs: 2_500_000,
        text: '2s',
      },
      { startUs: 4_000_000, endUs: 5_000_000, fadeInUs: 500_000 },
      { op: 'set_markers', add: [1_200_000, 123] },
    ],
  })
  expect(commands).toEqual(['state.get'])
  expect(() => readableTimeUs('beat:3', state)).toThrow('unavailable')
  expect(() => readableTimeUs('cut:0', state)).toThrow('unavailable')
})

test('widens timing fields without changing numeric bounds or unrelated strings', () => {
  const numeric = { type: 'integer', minimum: 0 }
  expect(
    withReadableTimeSchema({
      properties: {
        timeUs: numeric,
        size: numeric,
        add: { type: 'array', items: numeric },
      },
    })
  ).toMatchObject({
    properties: {
      timeUs: { anyOf: [numeric, { type: 'string' }] },
      size: numeric,
      add: { items: { anyOf: [numeric, { type: 'string' }] } },
    },
  })
})
