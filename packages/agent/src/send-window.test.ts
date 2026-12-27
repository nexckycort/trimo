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

test('drain waits for the final acknowledgement and propagates failures', async () => {
  const window = createSendWindow(8)
  await window.reserve(8)
  let finished = false
  const draining = window.drained().then(() => {
    finished = true
  })
  window.ack(7)
  await Promise.resolve()
  await Promise.resolve()
  expect(finished).toBe(false)
  window.ack(8)
  await draining
  expect(finished).toBe(true)
  await window.reserve(1)
  const interrupted = window.drained()
  window.fail(new Error('disconnected'))
  await expect(interrupted).rejects.toThrow('disconnected')
})
