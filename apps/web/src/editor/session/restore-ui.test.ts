import { expect, test } from 'bun:test'
import { addText, createProject, insertClips } from '@trimo/core'
import type { Tool } from '../tools/types'
import { restoreUi } from './restore-ui'

const project = addText(
  insertClips(
    createProject({ id: 'p1', name: 'Test', now: 0 }),
    [
      {
        clipId: 'clip-1',
        asset: {
          id: 'a1',
          uri: 'media/a1.mp4',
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

const icon = () => null
const Panel = () => null
const tools: Tool[] = [
  {
    id: 'audio',
    label: 'Audio',
    icon,
    scope: 'root',
    order: 1,
    menu: 'menu:audio',
  },
  {
    id: 'canvas',
    label: 'Canvas',
    icon,
    scope: 'root',
    order: 2,
    panel: Panel,
  },
  {
    id: 'audio.beats',
    label: 'Beats',
    icon,
    scope: 'menu:audio',
    order: 1,
    panel: Panel,
  },
  {
    id: 'clip.speed',
    label: 'Speed',
    icon,
    scope: 'clip',
    order: 1,
    panel: Panel,
  },
  {
    id: 'clip.split',
    label: 'Split',
    icon,
    scope: 'clip',
    order: 2,
    onPress: () => {},
  },
  {
    id: 'clip.locked',
    label: 'Locked',
    icon,
    scope: 'clip',
    order: 3,
    panel: Panel,
    isEnabled: () => false,
  },
]

const nothing = { selection: null, menu: null, panelId: null }

const restore = (saved: Partial<Parameters<typeof restoreUi>[0]>) =>
  restoreUi({ ...nothing, ...saved }, project, tools)

test('a selection that still exists comes back', () => {
  expect(restore({ selection: { scope: 'text', id: 'text-1' } })).toEqual({
    ...nothing,
    selection: { scope: 'text', id: 'text-1' },
  })
})

test('a selected item that no longer exists is not selected', () => {
  expect(restore({ selection: { scope: 'clip', id: 'gone' } }).selection).toBe(
    null
  )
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

test('a panel from another bar, an action or a disabled tool does not reopen', () => {
  expect(restore({ panelId: 'clip.speed' }).panelId).toBe(null)
  expect(restore({ panelId: 'audio.beats' }).panelId).toBe(null)
  const clip = { selection: { scope: 'clip', id: 'clip-1' } } as const
  expect(restore({ ...clip, panelId: 'clip.split' }).panelId).toBe(null)
  expect(restore({ ...clip, panelId: 'clip.locked' }).panelId).toBe(null)
  expect(restore({ ...clip, panelId: 'removed' }).panelId).toBe(null)
})

test('a panel of a selection that is gone does not reopen', () => {
  expect(
    restore({
      selection: { scope: 'clip', id: 'gone' },
      panelId: 'clip.speed',
    })
  ).toEqual(nothing)
})
