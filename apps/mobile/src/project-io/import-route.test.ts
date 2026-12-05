import { expect, test } from 'bun:test'
import { importPath, importRoute } from './import-route'

const picked =
  'content://com.android.providers.downloads.documents/document/msf%3A1000000055'

test('a picked content URI keeps its escapes after the decode expo-router applies on read', () => {
  expect(decodeURIComponent(importRoute(picked).params.uri)).toBe(picked)
})

test('a file opened from another app survives the URL parse and the screen read', () => {
  const query = new URL(importPath(picked), 'trimo://app').searchParams
  expect(decodeURIComponent(query.get('uri') ?? '')).toBe(picked)
})
