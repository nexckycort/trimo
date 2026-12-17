import { expect, test } from 'bun:test'
import { appVersion } from './app-version'

const config = { version: '1.19.0', ios: { version: '1.21.0' } }

test('iOS reports its own version when it has one', () => {
  expect(appVersion(config, 'ios')).toBe('1.21.0')
  expect(appVersion({ version: '1.19.0' }, 'ios')).toBe('1.19.0')
})

test('Android reports the shared version', () => {
  expect(appVersion(config, 'android')).toBe('1.19.0')
})

test('a build without a config has no version', () => {
  expect(appVersion(null, 'ios')).toBeUndefined()
})
