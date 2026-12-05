import { afterEach, expect, mock, test } from 'bun:test'
import {
  afterPreviewSync,
  markTimelineApplied,
  markTimelineSent,
  sentTimelineRevision,
} from './preview-sync-store'

const stops: (() => void)[] = []

afterEach(() => stops.splice(0).forEach((stop) => stop()))

const waitForSync = (timeoutMs = 1000) => {
  const done = mock()
  stops.push(afterPreviewSync(done, timeoutMs))
  return done
}

const sendAndApply = (revision: number) => {
  markTimelineSent(revision)
  markTimelineApplied(revision)
}

test('a sync waits for a timeline sent after it started', () => {
  sendAndApply(sentTimelineRevision() + 1)
  const done = waitForSync()
  markTimelineApplied(sentTimelineRevision())
  expect(done).not.toHaveBeenCalled()
  sendAndApply(sentTimelineRevision() + 1)
  expect(done).toHaveBeenCalledTimes(1)
})

test('a sync ignores a revision older than the last one sent', () => {
  const from = sentTimelineRevision()
  const done = waitForSync()
  markTimelineSent(from + 2)
  markTimelineApplied(from + 1)
  expect(done).not.toHaveBeenCalled()
  markTimelineApplied(from + 2)
  expect(done).toHaveBeenCalledTimes(1)
})

test('a sync ends on its own when the preview never reports', async () => {
  const done = waitForSync(5)
  markTimelineSent(sentTimelineRevision() + 1)
  await Bun.sleep(20)
  expect(done).toHaveBeenCalledTimes(1)
})

test('a stopped sync never finishes', async () => {
  const done = mock()
  afterPreviewSync(done, 5)()
  sendAndApply(sentTimelineRevision() + 1)
  await Bun.sleep(20)
  expect(done).not.toHaveBeenCalled()
})
