import { expect, test } from 'bun:test'
import { exportIssue, whenEncoderFree } from './export-recovery'

const issue = (message: string) =>
  exportIssue(new Error('exportVideo failed\n→ Caused by: ' + message))

test('recognizes wrapped native errors and leaves unknown failures alone', () => {
  expect(issue('The export was cancelled')).toBe('cancelled')
  expect(issue('Disk Full')).toBe('space')
  expect(issue('Disco lleno')).toBe('space')
  expect(issue('Invalid sample cursor')).toBe('unknown')
  expect(exportIssue({ code: 'ERR_EXPORT_PERMISSION' })).toBe('permission')
})

test('a previous export can drain before the next starts', async () => {
  let calls = 0
  const value = await whenEncoderFree(
    new AbortController().signal,
    async () => {
      if (++calls === 1)
        throw new Error('failed → Caused by: An export is already running')
      return 42
    }
  )
  expect(value).toBe(42)
  expect(calls).toBe(2)
})

test('closing the sheet prevents a delayed export', async () => {
  const controller = new AbortController()
  controller.abort()
  let calls = 0
  await expect(
    whenEncoderFree(controller.signal, async () => ++calls)
  ).rejects.toThrow()
  expect(calls).toBe(0)
})
