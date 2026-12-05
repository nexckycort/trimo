import { expect, test } from 'bun:test'
import { keyAction } from './keys'

const press = (
  key: string,
  modifiers: Partial<
    Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>
  > = {}
) =>
  keyAction({
    key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...modifiers,
  })

test('undo and redo work with Ctrl on Linux and Windows and Cmd on macOS', () => {
  expect(press('z', { ctrlKey: true })).toBe('undo')
  expect(press('z', { metaKey: true })).toBe('undo')
  expect(press('Z', { metaKey: true, shiftKey: true })).toBe('redo')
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

test('browser shortcuts are left alone', () => {
  expect(press('s', { ctrlKey: true })).toBeNull()
  expect(press('s', { altKey: true })).toBeNull()
  expect(press('q')).toBeNull()
})
