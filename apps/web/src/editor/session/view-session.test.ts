import { expect, test } from 'bun:test'
import {
  decodeViewSession,
  encodeViewSession,
  NO_VIEW_SESSION,
} from './view-session'

test('the playhead, zoom, selection and open panel survive a round trip', () => {
  const session = {
    playheadUs: 4_200_000,
    view: { startUs: -143_230.5, pxPerSecond: 180 },
    selection: { scope: 'text', id: 't1' },
    menu: null,
    panelId: 'text.style',
  } as const
  expect(decodeViewSession(encodeViewSession(session))).toEqual(session)
})

test('a session saved before the selection was kept still opens', () => {
  expect(
    decodeViewSession(
      JSON.stringify({
        version: 1,
        playheadUs: 2_000_000,
        view: { startUs: 0, pxPerSecond: 90 },
      })
    )
  ).toEqual({
    ...NO_VIEW_SESSION,
    playheadUs: 2_000_000,
    view: { startUs: 0, pxPerSecond: 90 },
  })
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

test('a selection with an unknown scope damages the session', () => {
  expect(
    decodeViewSession(
      JSON.stringify({
        version: 1,
        playheadUs: 1,
        view: null,
        selection: { scope: 'ghost', id: 'x' },
      })
    )
  ).toEqual(NO_VIEW_SESSION)
})
