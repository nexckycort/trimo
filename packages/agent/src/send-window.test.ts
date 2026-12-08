import { expect, test } from 'bun:test'
import { createSendWindow } from './send-window.ts'

test('reserves within the window and resumes after acknowledgement', async () => {
  const window = createSendWindow(4)
  await window.reserve(4)
  let resumed = false
  const pending = window.reserve(1).then(() => {
    resumed = true
  })
  await Promise.resolve()
  expect(resumed).toBe(false)
  window.ack(4)
  await pending
  expect(resumed).toBe(true)
})

test('fails blocked reservations', async () => {
  const window = createSendWindow(1)
  await window.reserve(1)
  const pending = window.reserve(1)
  window.fail(new Error('closed'))
  await expect(pending).rejects.toThrow('closed')
})
