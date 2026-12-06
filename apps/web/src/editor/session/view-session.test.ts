import { expect, test } from 'bun:test'
import {
  decodeViewSession,
  encodeViewSession,
  NO_VIEW_SESSION,
} from './view-session'

test('the playhead and zoom survive a round trip', () => {
  const session = {
    playheadUs: 4_200_000,
    view: { startUs: -143_230.5, pxPerSecond: 180 },
  }
  expect(decodeViewSession(encodeViewSession(session))).toEqual(session)
})

test('a missing or damaged session opens at the start', () => {
  expect(decodeViewSession(null)).toEqual(NO_VIEW_SESSION)
  expect(decodeViewSession('{"version":1,')).toEqual(NO_VIEW_SESSION)
  expect(
    decodeViewSession(
      JSON.stringify({
        version: 1,
        playheadUs: -3,
        view: null,
      })
    )
  ).toEqual(NO_VIEW_SESSION)
  expect(
    decodeViewSession(
      JSON.stringify({
        version: 1,
        playheadUs: 0,
        view: { startUs: 0, pxPerSecond: 0 },
      })
    )
  ).toEqual(NO_VIEW_SESSION)
})
