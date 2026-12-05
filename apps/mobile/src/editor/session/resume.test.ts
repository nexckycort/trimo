import { expect, test } from 'bun:test'
import { launchPath } from './resume'

test('a launch from the home screen goes back into the project being edited', () => {
  expect(launchPath('trimo:///', 'p1')).toBe('/editor/p1')
  expect(launchPath('trimo://', 'p1')).toBe('/editor/p1')
  expect(launchPath('/', 'p1')).toBe('/editor/p1')
  expect(launchPath('', 'p1')).toBe('/editor/p1')
})

test('a launch with nothing being edited opens where it was asked to', () => {
  expect(launchPath('trimo:///', null)).toBe('trimo:///')
})

test('a link to another screen wins over the project being edited', () => {
  expect(launchPath('trimo:///settings', 'p1')).toBe('trimo:///settings')
  expect(launchPath('/import?uri=a', 'p1')).toBe('/import?uri=a')
})
