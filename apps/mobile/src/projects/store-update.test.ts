import { expect, test } from 'bun:test'
import {
  decodeRelease,
  publishedVersion,
  shouldOffer,
  storeFor,
} from './store-update'

const WEEK = 604_800_000

test('each platform opens its own listing', () => {
  expect(storeFor('ios')?.listing).toBe(
    'https://apps.apple.com/app/id6843011187'
  )
  expect(storeFor('android')?.listing).toBe(
    'https://play.google.com/store/apps/details?id=com.vornway.trimo2'
  )
  expect(storeFor('web')).toBeNull()
})

test('the published version comes from a valid lookup only', () => {
  expect(
    publishedVersion('{"resultCount":1,"results":[{"version":"1.29.0"}]}')
  ).toBe('1.29.0')
  for (const json of [
    '{"resultCount":0,"results":[]}',
    '{"results":[{"version":"Varies with device"}]}',
    '{"results":[{"version":"2.0.0-beta"}]}',
    '{"error":"unavailable"}',
    '<html></html>',
  ])
    expect(publishedVersion(json)).toBeNull()
})

test('only a newer numeric version is offered', () => {
  expect(shouldOffer({ version: '1.10.0' }, '1.9.9', 0)).toBe(true)
  expect(shouldOffer({ version: '1.10.10' }, '1.10.9', 0)).toBe(true)
  for (const version of ['1.10.9', '1.9.99', '0.99.99', '', '2.0', '2.x.0'])
    expect(shouldOffer({ version }, '1.10.9', 0)).toBe(false)
  expect(shouldOffer(null, '1.10.9', 0)).toBe(false)
  expect(shouldOffer({ version: '2.0.0' }, null, 0)).toBe(false)
})

test('a postponed version comes back after a week', () => {
  const release = { version: '2.0.0', postponedAt: 1 }
  expect(shouldOffer(release, '1.0.0', WEEK)).toBe(false)
  expect(shouldOffer(release, '1.0.0', WEEK + 1)).toBe(true)
  expect(shouldOffer(release, '1.0.0', 0)).toBe(true)
})

test('a damaged saved release is ignored', () => {
  expect(decodeRelease('{"version":"2.0.0","postponedAt":5}')).toEqual({
    version: '2.0.0',
    postponedAt: 5,
  })
  expect(decodeRelease('{"version":2}')).toBeNull()
  expect(decodeRelease('')).toBeNull()
})
