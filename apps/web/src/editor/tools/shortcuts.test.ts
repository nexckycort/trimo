import { describe, expect, test } from 'bun:test'
import type { HotkeyChord } from '@tanstack/react-hotkeys'
import { createProject } from '@trimo/core'
import { shortcutsOf, toolForShortcut } from './shortcuts'
import type { Tool, ToolState } from './types'

const Icon = () => null

const action = (id: string, shortcut: HotkeyChord[], enabled = true): Tool => ({
  id,
  label: id,
  icon: Icon,
  scope: 'clip',
  order: 0,
  shortcut,
  isEnabled: () => enabled,
  onPress: () => {},
})

const state: ToolState = {
  project: createProject({ id: 'p', name: 'p', now: 0 }),
  selection: null,
}

describe('toolForShortcut', () => {
  const tools = [
    action('split', ['S']),
    action('delete', ['Delete', 'Backspace']),
    action('reverse', ['R'], false),
  ]

  test('finds the tool bound to a key', () => {
    expect(toolForShortcut(tools, 'S', state)?.id).toBe('split')
    expect(toolForShortcut(tools, 'Backspace', state)?.id).toBe('delete')
  })

  test('skips disabled tools and unbound keys', () => {
    expect(toolForShortcut(tools, 'R', state)).toBeUndefined()
    expect(toolForShortcut(tools, 'X', state)).toBeUndefined()
  })

  test('picks the visible one of two tools sharing a key', () => {
    const toggle = [
      { ...action('linked', ['K']), isVisible: () => false },
      { ...action('unlinked', ['K']), isVisible: () => true },
    ]
    expect(toolForShortcut(toggle, 'K', state)?.id).toBe('unlinked')
  })
})

test('two tools sharing a key register it once', () => {
  const tools = [action('link', ['K']), action('unlink', ['K', 'Delete'])]
  expect(shortcutsOf(tools)).toEqual(['K', 'Delete'])
})
