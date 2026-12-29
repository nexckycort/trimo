import { expect, test } from 'bun:test'
import {
  latestMediaCheck,
  localMediaChecks,
  missingLocalFiles,
  missingPreviewProxies,
  needsMediaRefresh,
} from './media-refresh'

test('recheck gallery access after read failures, not codec errors', () => {
  expect(
    needsMediaRefresh(
      'ERROR_CODE_IO_FILE_NOT_FOUND: File not found for uri: content://media/picker/0'
    )
  ).toBe(true)
  expect(
    needsMediaRefresh(
      'ERROR_CODE_IO_FILE_NOT_FOUND: open failed: EFAULT (Bad address)'
    )
  ).toBe(true)
  expect(needsMediaRefresh('Some media could not be read')).toBe(true)
  expect(needsMediaRefresh('overlappingSegments')).toBe(false)
  expect(needsMediaRefresh('Video frame processing error')).toBe(false)
})

test('an older scan cannot publish after a new project or permission change', () => {
  const begin = latestMediaCheck()
  const first = begin()
  expect(first()).toBe(true)
  const second = begin()
  expect(first()).toBe(false)
  expect(second()).toBe(true)
})

test('only discard vanished local proxies still in use by this project', () => {
  const adopted = {
    gone: 'file:///gone',
    valid: 'file:///valid',
    changed: 'file:///old',
    gallery: 'content://media/1',
    other: 'file:///other',
  }
  expect(
    missingPreviewProxies(
      ['gone', 'valid', 'changed', 'gallery', 'original'],
      adopted,
      { ...adopted, changed: 'file:///new' },
      (uri) => uri === 'file:///valid'
    )
  ).toEqual(new Set(['gone']))
})

test('check local originals once and keep files on inconclusive reads', async () => {
  const checked: string[] = []
  const missing = await missingLocalFiles(
    [
      'file:///lost',
      'file:///lost',
      'file:///ok',
      'file:///locked',
      'content://gallery',
      'ph://photo',
    ],
    async (uri) => {
      checked.push(uri)
      if (uri.endsWith('locked')) throw new Error('locked')
      return uri.endsWith('ok')
    }
  )
  expect(missing).toEqual(['file:///lost'])
  expect(checked).toHaveLength(3)
})

test('foreground checks retain pending originals until the latest check commits', () => {
  const begin = localMediaChecks()
  const original = 'file:///lost'
  const sources = [original, 'file:///removed', 'ph://gallery']
  const error = begin(sources, [], true)
  const active = begin([original, 'file:///new'], [], false)
  expect(active.files).toEqual([original])
  error.finish()
  const latest = begin(sources, [], false)
  expect(latest.files).toEqual([original])
  latest.finish()
  expect(begin(sources, [], false).files).toEqual([])
  expect(begin(sources, [original], false).files).toEqual([original])
})
