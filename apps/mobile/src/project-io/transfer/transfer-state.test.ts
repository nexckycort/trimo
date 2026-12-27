import { expect, test } from 'bun:test'
import {
  aggregateTransferProgress,
  initialTransferState,
  reduceTransferState,
  createTransferProgressStore,
  transferProgressId,
} from './transfer-state'

test('the screen reducer tracks connection, transfer, import, and receipt states', () => {
  const ready = reduceTransferState(initialTransferState, {
    _tag: 'Ready',
    code: 'ABCD-EFGH-JKLM-NPQR',
    url: 'http://192.168.1.2:4567',
  })
  const contacted = reduceTransferState(ready, { _tag: 'Contacted' })
  const transfer = reduceTransferState(contacted, {
    _tag: 'TransferStarted',
    id: 'incoming/a1',
    direction: 'upload',
    name: 'Summer cut',
  })
  expect(transfer).toMatchObject({
    _tag: 'Ready',
    activity: { _tag: 'Transferring', name: 'Summer cut' },
  })
  const importing = reduceTransferState(transfer, {
    _tag: 'Host',
    event: { _tag: 'Importing', id: 'a1' },
  })
  expect(importing).toMatchObject({
    _tag: 'Ready',
    activity: { _tag: 'Importing' },
  })
  expect(
    reduceTransferState(importing, {
      _tag: 'Received',
      projectId: 'project-1',
      name: 'Summer cut',
      assetIds: ['video-1'],
    })
  ).toMatchObject({
    _tag: 'Ready',
    activity: { _tag: 'Received', projectId: 'project-1' },
  })
})

test('the no-contact hint appears only while the screen is idle', () => {
  const ready = reduceTransferState(initialTransferState, {
    _tag: 'Ready',
    code: 'ABCD-EFGH-JKLM-NPQR',
    url: 'http://192.168.1.2:4567',
  })
  expect(reduceTransferState(ready, { _tag: 'Hint' })).toMatchObject({
    _tag: 'Ready',
    networkHint: true,
  })
  expect(
    reduceTransferState(reduceTransferState(ready, { _tag: 'Contacted' }), {
      _tag: 'Hint',
    })
  ).toMatchObject({ _tag: 'Ready', networkHint: false })
})

test('file progress adds each file once and groups files by transfer', () => {
  const group = {
    direction: 'upload' as const,
    name: 'Summer cut',
    bytes: 0,
    total: 300,
  }
  const first = aggregateTransferProgress(group, new Map(), {
    key: 'incoming/a1/project.json',
    direction: 'upload',
    bytes: 80,
    total: 100,
    done: false,
  })
  const second = aggregateTransferProgress(first.progress, first.files, {
    key: 'incoming/a1/project.json',
    direction: 'upload',
    bytes: 90,
    total: 100,
    done: false,
  })
  const third = aggregateTransferProgress(second.progress, second.files, {
    key: 'incoming/a1/media/clip.mp4',
    direction: 'upload',
    bytes: 50,
    total: 200,
    done: false,
  })
  expect(first.progress.bytes).toBe(80)
  expect(second.progress.bytes).toBe(90)
  expect(third.progress).toMatchObject({ bytes: 140, total: 300 })
  expect(transferProgressId('incoming/a1/media/clip.mp4')).toBe('incoming/a1')
  expect(transferProgressId('offer/media/clip.mp4')).toBe('offer')
})

test('completed download ranges add to one file progress', () => {
  const group = {
    direction: 'download' as const,
    name: 'Cut',
    bytes: 0,
    total: 100,
  }
  const first = aggregateTransferProgress(group, new Map(), {
    key: 'offer/media/clip.mp4',
    direction: 'download',
    bytes: 40,
    total: 40,
    done: true,
  })
  const second = aggregateTransferProgress(first.progress, first.files, {
    key: 'offer/media/clip.mp4',
    direction: 'download',
    bytes: 60,
    total: 60,
    done: true,
  })
  expect(second.progress.bytes).toBe(100)
})

test('startup failures allow retry before the first code arrives', () => {
  const failed = reduceTransferState(initialTransferState, {
    _tag: 'TransferFailed',
    result: 'Failed',
  })
  expect(failed._tag).toBe('StartFailed')
  expect(reduceTransferState(failed, { _tag: 'Restarting' })).toEqual(
    initialTransferState
  )
})

test('a repeated offer starts with only the first file downloaded', () => {
  const store = createTransferProgressStore()
  const group = {
    direction: 'download' as const,
    name: 'Draft',
    bytes: 0,
    total: 100,
  }
  store.begin('offer', group)
  const receive = (key: string, bytes: number, done = true) =>
    store.update(
      {
        key: 'offer/' + key,
        bytes,
        total: bytes,
        direction: 'download',
        done,
      },
      group
    ).progress.bytes
  expect(receive('project.json', 20)).toBe(20)
  expect(receive('clip.mp4', 80, false)).toBe(100)
  expect(receive('clip.mp4', 80)).toBe(100)
  expect(receive('project.json', 20)).toBe(20)
})

test('a finished offer shows as sent even when files were skipped', () => {
  const ready = reduceTransferState(initialTransferState, {
    _tag: 'Ready',
    code: 'ABCD-EFGH-JKLM-NPQR',
    url: 'http://192.168.1.2:4567',
  })
  const sending = reduceTransferState(ready, {
    _tag: 'TransferStarted',
    id: 'offer',
    direction: 'download',
    name: 'Cut',
  })
  expect(
    reduceTransferState(sending, {
      _tag: 'Host',
      event: { _tag: 'OfferReceived' },
    })
  ).toMatchObject({ _tag: 'Ready', activity: { _tag: 'Sent' } })
})
