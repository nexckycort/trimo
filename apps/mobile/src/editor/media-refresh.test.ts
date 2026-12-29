import { expect, test } from 'bun:test'
import { latestMediaCheck, needsMediaRefresh } from './media-refresh'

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
