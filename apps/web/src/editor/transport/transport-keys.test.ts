import { expect, test } from 'bun:test'
import { transportAction } from './transport-keys'

const press = (key: string, modifiers: Partial<Record<string, boolean>> = {}) =>
  transportAction({
    key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    repeat: false,
    ...modifiers,
  })

test('space toggles playback once per press', () => {
  expect(press(' ')).toBe('toggle')
  expect(press(' ', { repeat: true })).toBeNull()
})

test('J, K and L shuttle in either case', () => {
  expect(press('j')).toBe('j')
  expect(press('K')).toBe('k')
  expect(press('l', { repeat: true })).toBeNull()
})

test('command key combinations are left to the editor shortcuts', () => {
  expect(press('z', { ctrlKey: true })).toBeNull()
  expect(press(' ', { metaKey: true })).toBeNull()
  expect(press('l', { ctrlKey: true })).toBeNull()
})

test('home, end and the arrows move the playhead', () => {
  expect(press('Home')).toBe('start')
  expect(press('End')).toBe('end')
  expect(press('ArrowLeft')).toBe('stepBack')
  expect(press('ArrowRight')).toBe('stepForward')
  expect(press('ArrowRight', { altKey: true })).toBeNull()
})

test('F toggles the full screen preview once per press', () => {
  expect(press('f')).toBe('fullscreen')
  expect(press('F')).toBe('fullscreen')
  expect(press('f', { repeat: true })).toBeNull()
  expect(press('F', { shiftKey: true })).toBeNull()
})
