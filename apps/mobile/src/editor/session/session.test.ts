import { expect, test } from 'bun:test'
import { addText, createProject, insertClips } from '@trimo/core'
import { MAX_PX_PER_SECOND, MIN_PX_PER_SECOND } from '../timeline/geometry'
import type { Tool } from '../tools/types'
import { encodeSession, FRESH_VIEW, restoreSession } from './session'

const project = addText(
  insertClips(
    createProject({ id: 'p1', name: 'Test', now: 0 }),
    [
      {
        clipId: 'clip-1',
        asset: {
          id: 'a1',
          uri: 'file:///media/a1.mp4',
          kind: 'video',
          durationUs: 4_000_000,
          width: 1920,
          height: 1080,
        },
      },
    ],
    0
  ),
  'text-1',
  0,
  'Hi'
)

const symbol = {
  ios: 'scissors',
  android: 'content_cut',
  web: 'content_cut',
} as const
const Panel = () => null
const tools: Tool[] = [
  {
    id: 'audio',
    label: 'Audio',
    symbol,
    scope: 'root',
    order: 1,
    menu: 'menu:audio',
  },
  {
    id: 'canvas',
    label: 'Canvas',
    symbol,
    scope: 'root',
    order: 2,
    panel: Panel,
  },
  {
    id: 'audio.beats',
    label: 'Beats',
    symbol,
    scope: 'menu:audio',
    order: 1,
    panel: Panel,
  },
  {
    id: 'clip.speed',
    label: 'Speed',
    symbol,
    scope: 'clip',
    order: 1,
    panel: Panel,
  },
  {
    id: 'clip.split',
    label: 'Split',
    symbol,
    scope: 'clip',
    order: 2,
    onPress: () => {},
  },
  {
    id: 'clip.reverse',
    label: 'Reverse',
    symbol,
    scope: 'clip',
    order: 3,
    panel: Panel,
    isEnabled: () => false,
  },
]

const saved = (view: Partial<typeof FRESH_VIEW>) =>
  encodeSession({ ...FRESH_VIEW, ...view })

const restore = (view: Partial<typeof FRESH_VIEW>) =>
  restoreSession(saved(view), project, tools)

test('a project that was never left opens at the start', () => {
  expect(restoreSession(null, project, tools)).toBe(FRESH_VIEW)
})

test('a damaged session opens at the start', () => {
  expect(restoreSession('{"version":1,"playheadUs":', project, tools)).toBe(
    FRESH_VIEW
  )
  expect(restoreSession('{"version":2}', project, tools)).toBe(FRESH_VIEW)
})

test('the playhead, the zoom and the selection come back', () => {
  const view = {
    ...FRESH_VIEW,
    playheadUs: 1_500_000,
    pxPerSecond: 120,
    selection: { scope: 'clip', id: 'clip-1' },
  } as const
  expect(restore(view)).toEqual(view)
})

test('a playhead past the end stops at the end', () => {
  expect(restore({ playheadUs: 9_000_000 }).playheadUs).toBe(4_000_000)
  expect(restore({ playheadUs: -5 }).playheadUs).toBe(0)
})

test('the zoom stays within what a pinch can reach', () => {
  expect(restore({ pxPerSecond: 5000 }).pxPerSecond).toBe(MAX_PX_PER_SECOND)
  expect(restore({ pxPerSecond: 0 }).pxPerSecond).toBe(MIN_PX_PER_SECOND)
})

test('a selected item that no longer exists is not selected', () => {
  expect(restore({ selection: { scope: 'clip', id: 'gone' } }).selection).toBe(
    null
  )
  expect(
    restore({ selection: { scope: 'text', id: 'text-1' } }).selection
  ).toEqual({ scope: 'text', id: 'text-1' })
})

test('an open menu comes back, an unknown one does not', () => {
  expect(restore({ menu: 'menu:audio' }).menu).toBe('menu:audio')
  expect(restore({ menu: 'menu:removed' }).menu).toBe(null)
})

test('a panel reopens when its tool is on the bar that comes back', () => {
  expect(restore({ panelId: 'canvas' }).panelId).toBe('canvas')
  expect(restore({ menu: 'menu:audio', panelId: 'audio.beats' }).panelId).toBe(
    'audio.beats'
  )
  expect(
    restore({
      selection: { scope: 'clip', id: 'clip-1' },
      panelId: 'clip.speed',
    }).panelId
  ).toBe('clip.speed')
})

test('a panel stays closed when its selection is gone', () => {
  expect(
    restore({ selection: { scope: 'clip', id: 'gone' }, panelId: 'clip.speed' })
      .panelId
  ).toBe(null)
})

test('a panel stays closed when its tool is disabled, an action or unknown', () => {
  const selection = { scope: 'clip', id: 'clip-1' } as const
  expect(restore({ selection, panelId: 'clip.reverse' }).panelId).toBe(null)
  expect(restore({ selection, panelId: 'clip.split' }).panelId).toBe(null)
  expect(restore({ selection, panelId: 'clip.removed' }).panelId).toBe(null)
})
