import { expect, test } from 'bun:test'
import { FLAG_DEFAULTS } from '../lib/flag-defaults'
import { postponed, storeUpdate } from './store-update'

test('the default switch suppresses even a configured release', () => {
  expect(
    storeUpdate(FLAG_DEFAULTS['store-update'], 'ios', '1.0.0', '2.0.0', 'Fix')
  ).toBeNull()
})

test('only newer numeric releases lead to the official platform listing', () => {
  expect(storeUpdate(true, 'ios', '1.9.9', '1.10.0', ' Fix ')).toEqual({
    version: '1.10.0',
    notes: 'Fix',
    url: 'https://apps.apple.com/app/id6843011187',
  })
  expect(storeUpdate(true, 'android', '1.10.9', '1.10.10', 'Fix')?.url).toBe(
    'https://play.google.com/store/apps/details?id=com.vornway.trimo2'
  )
  for (const target of [
    '1.10.9',
    '1.9.99',
    '0.99.99',
    '',
    '2.0',
    '2.0.0-beta',
    '2.x.0',
  ]) {
    expect(storeUpdate(true, 'ios', '1.10.9', target, 'Fix')).toBeNull()
  }
})

test('missing local version, translated notes or store suppress the notice', () => {
  expect(storeUpdate(true, 'ios', null, '2.0.0', 'Fix')).toBeNull()
  expect(storeUpdate(true, 'android', '1.0.0', '2.0.0', '  ')).toBeNull()
  expect(storeUpdate(true, 'web', '1.0.0', '2.0.0', 'Fix')).toBeNull()
})

test('a dismissal lasts seven days for just that target', () => {
  const week = 604_800_000
  expect(postponed('2.0.0:1', '2.0.0', week)).toBe(true)
  expect(postponed('2.0.0:1', '2.0.0', week + 1)).toBe(false)
  expect(postponed('2.0.0:1', '2.0.1', 2)).toBe(false)
  expect(postponed('2.0.0:bad', '2.0.0', 2)).toBe(false)
})
