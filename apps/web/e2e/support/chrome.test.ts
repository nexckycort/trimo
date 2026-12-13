import { expect, test } from 'bun:test'
import { chromeExecutable } from './chrome'

test('finds Chrome installed as google-chrome-stable', () => {
  expect(
    chromeExecutable(
      undefined,
      (path) => path === '/usr/bin/google-chrome-stable'
    )
  ).toBe('/usr/bin/google-chrome-stable')
})

test('finds Chrome in its install directory', () => {
  expect(
    chromeExecutable(undefined, (path) => path === '/opt/google/chrome/chrome')
  ).toBe('/opt/google/chrome/chrome')
})

test('prefers the TRIMO_CHROMIUM_PATH override', () => {
  expect(chromeExecutable('/custom/chrome', () => true)).toBe('/custom/chrome')
})
