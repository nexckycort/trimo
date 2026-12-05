import { expect, test } from 'bun:test'
import { busyUntilEditorOpens, busyWhile, editorOpened, useBusy } from './busy'

test('the app is busy until the task settles', async () => {
  const gate = Promise.withResolvers<string>()
  const task = busyWhile(() => gate.promise)
  expect(useBusy.getState().pending).toBe(1)
  gate.resolve('done')
  expect(await task).toBe('done')
  expect(useBusy.getState().pending).toBe(0)
})

test('nested tasks keep the app busy until the last one settles', async () => {
  const inner = Promise.withResolvers<void>()
  const outer = busyWhile(async () => {
    await busyWhile(() => inner.promise)
    expect(useBusy.getState().pending).toBe(1)
  })
  expect(useBusy.getState().pending).toBe(2)
  inner.resolve()
  await outer
  expect(useBusy.getState().pending).toBe(0)
})

test('a failed task stops being busy and still rejects', async () => {
  const task = busyWhile(() => Promise.reject(new Error('no picker')))
  await expect(task).rejects.toThrow('no picker')
  expect(useBusy.getState().pending).toBe(0)
})

test('the app stays busy from the new project until its editor opens', () => {
  busyUntilEditorOpens()
  expect(useBusy.getState().openingEditor).toBe(true)
  editorOpened()
  expect(useBusy.getState().openingEditor).toBe(false)
})
