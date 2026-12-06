import { describe, expect, test } from 'bun:test'
import { createProject } from '@trimo/core'
import {
  editorKeyAction,
  shortcutLabel,
  shortcutOf,
  toolForShortcut,
} from './shortcuts'
import type { Tool, ToolState } from './types'

const key = (value: string, modifiers: Partial<KeyboardEventInit> = {}) => ({
  key: value,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
})

const Icon = () => null

const action = (id: string, shortcut: string[], enabled = true): Tool => ({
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

describe('shortcutOf', () => {
  test('lowercases plain keys', () => {
    expect(shortcutOf(key('s'))).toBe('s')
    expect(shortcutOf(key('Delete'))).toBe('delete')
  })

  test('folds Shift into the name of a shifted letter', () => {
    expect(shortcutOf(key('F', { shiftKey: true }))).toBe('shift+f')
  })

  test('treats Ctrl and Cmd alike', () => {
    expect(shortcutOf(key('z', { ctrlKey: true }))).toBe('mod+z')
    expect(shortcutOf(key('Z', { metaKey: true, shiftKey: true }))).toBe(
      'mod+shift+z'
    )
  })

  test('ignores Alt chords and lone modifiers', () => {
    expect(shortcutOf(key('s', { altKey: true }))).toBeNull()
    expect(shortcutOf(key('Shift', { shiftKey: true }))).toBeNull()
  })
})

describe('editorKeyAction', () => {
  test('maps Escape to back and the undo chords', () => {
    expect(editorKeyAction('escape')).toBe('back')
    expect(editorKeyAction('mod+z')).toBe('undo')
    expect(editorKeyAction('mod+shift+z')).toBe('redo')
    expect(editorKeyAction('mod+y')).toBe('redo')
    expect(editorKeyAction('s')).toBeNull()
  })
})

describe('toolForShortcut', () => {
  const tools = [
    action('split', ['s']),
    action('delete', ['delete', 'backspace']),
    action('reverse', ['r'], false),
  ]

  test('finds the tool bound to a key', () => {
    expect(toolForShortcut(tools, 's', state)?.id).toBe('split')
    expect(toolForShortcut(tools, 'backspace', state)?.id).toBe('delete')
  })

  test('skips disabled tools and unbound keys', () => {
    expect(toolForShortcut(tools, 'r', state)).toBeUndefined()
    expect(toolForShortcut(tools, 'x', state)).toBeUndefined()
  })

  test('picks the visible one of two tools sharing a key', () => {
    const toggle = [
      { ...action('linked', ['k']), isVisible: () => false },
      { ...action('unlinked', ['k']), isVisible: () => true },
    ]
    expect(toolForShortcut(toggle, 'k', state)?.id).toBe('unlinked')
  })
})

describe('shortcutLabel', () => {
  test('spells keys out on Windows and Linux', () => {
    expect(shortcutLabel('shift+f', false)).toBe('Shift+F')
    expect(shortcutLabel('delete', false)).toBe('Del')
  })

  test('uses symbols on a Mac', () => {
    expect(shortcutLabel('shift+f', true)).toBe('⇧F')
    expect(shortcutLabel('mod+z', true)).toBe('⌘Z')
  })
})
