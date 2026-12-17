import { expect, test } from 'bun:test'
import type { HotkeyPlatform } from '@tanstack/react-hotkeys'
import { keyAction } from './keys'

const press = (
  key: string,
  modifiers: Partial<
    Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>
  > = {},
  platform: HotkeyPlatform = 'linux'
) => {
  const event: unknown = {
    key,
    code: '',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    getModifierState: () => false,
    ...modifiers,
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Bun has no KeyboardEvent, so matching gets a stand-in
  return keyAction(event as KeyboardEvent, platform)
}

test('undo and redo work with Ctrl on Linux and Windows and Cmd on macOS', () => {
  expect(press('z', { ctrlKey: true })).toBe('undo')
  expect(press('z', { metaKey: true }, 'mac')).toBe('undo')
  expect(press('Z', { metaKey: true, shiftKey: true }, 'mac')).toBe('redo')
  expect(press('y', { ctrlKey: true })).toBe('redo')
})

test('Shift+Z fits the project and plain keys edit', () => {
  expect(press('Z', { shiftKey: true })).toBe('fit')
  expect(press('s')).toBe('split')
  expect(press('Backspace')).toBe('delete')
  expect(press('Delete')).toBe('delete')
  expect(press('+')).toBe('zoomIn')
  expect(press('-')).toBe('zoomOut')
})

test('split variants delete the piece behind or ahead of the cut', () => {
  expect(press('S', { shiftKey: true })).toBe('splitBack')
  expect(press('S', { shiftKey: true, ctrlKey: true })).toBe('splitForward')
  expect(press('S', { shiftKey: true, metaKey: true }, 'mac')).toBe(
    'splitForward'
  )
})

test('the clipboard keys copy, cut and paste clips', () => {
  expect(press('c', { ctrlKey: true })).toBe('copy')
  expect(press('x', { metaKey: true }, 'mac')).toBe('cut')
  expect(press('v', { ctrlKey: true })).toBe('paste')
  expect(press('a', { ctrlKey: true })).toBe('selectAll')
  expect(press('c')).toBeUndefined()
  expect(press('v')).toBeUndefined()
})

test('browser shortcuts are left alone', () => {
  expect(press('s', { ctrlKey: true })).toBeUndefined()
  expect(press('s', { altKey: true })).toBeUndefined()
  expect(press('q')).toBeUndefined()
})
