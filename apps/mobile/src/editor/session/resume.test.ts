import { expect, test } from 'bun:test'
import { launchPath } from './resume'

const P1 = { id: 'p1', fromTemplate: false }

test('a launch from the home screen goes back into the project being edited', () => {
  expect(launchPath('trimo:///', P1)).toBe('/editor/p1')
  expect(launchPath('trimo://', P1)).toBe('/editor/p1')
  expect(launchPath('/', P1)).toBe('/editor/p1')
  expect(launchPath('', P1)).toBe('/editor/p1')
})

test('a launch with nothing being edited opens where it was asked to', () => {
  expect(launchPath('trimo:///', null)).toBe('trimo:///')
})

test('a link to another screen wins over the project being edited', () => {
  expect(launchPath('trimo:///settings', P1)).toBe('trimo:///settings')
  expect(launchPath('/import?uri=a', P1)).toBe('/import?uri=a')
})

test('a project made from a template goes back into the template editor', () => {
  expect(launchPath('/', { id: 'p1', fromTemplate: true })).toBe(
    '/template-editor/p1'
  )
})
