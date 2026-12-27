import { describe, expect, it } from 'bun:test'
import {
  canResumeAt,
  groupTransferCode,
  mapIncomingReply,
  partialName,
  retrying,
  sequential,
  stagedName,
  UPLOAD_CHUNK_BYTES,
  uploadChunkEnd,
} from './transfer-plan'

const offered = (createdAt: number) => ({
  archive: {
    format: 'trimo-project' as const,
    formatVersion: 1,
    appVersion: '1',
    createdAt,
  },
})

describe('transfer planning', () => {
  it('resumes only from valid staged lengths', () => {
    expect(canResumeAt(40, 100)).toBe(40)
    expect(canResumeAt(100, 100)).toBe(100)
    expect(canResumeAt(101, 100)).toBe(0)
  })

  it('names a partial file by its path and size', () => {
    expect(stagedName({ path: 'media/a.mp4', bytes: 20 })).toBe(
      '20-media-a.mp4'
    )
    expect(stagedName({ path: 'media/a.mp4', bytes: 21 })).not.toBe(
      stagedName({ path: 'media/a.mp4', bytes: 20 })
    )
    expect(stagedName({ path: 'luts/a.cube', bytes: 20 })).toBe(
      '20-luts-a.cube'
    )
  })

  it('never shares a partial file between two offers', () => {
    const file = { path: 'media/a.mp4', bytes: 20 }
    expect(partialName(offered(1), file)).toBe(partialName(offered(1), file))
    expect(partialName(offered(1), file)).not.toBe(
      partialName(offered(2), file)
    )
    expect(partialName(offered(1), file)).not.toBe(stagedName(file))
  })

  it('maps validated incoming replies to explicit outcomes', () => {
    expect(mapIncomingReply({ _tag: 'NoSpace', freeBytes: 5 })).toEqual({
      _tag: 'NoSpace',
      freeBytes: 5,
    })
    expect(mapIncomingReply({ _tag: 'Busy' })).toEqual({ _tag: 'Busy' })
    expect(mapIncomingReply({ nope: true })).toEqual({ _tag: 'Interrupted' })
  })

  it('plans bounded upload slices', () => {
    expect(uploadChunkEnd(0, UPLOAD_CHUNK_BYTES * 2 + 5)).toBe(
      UPLOAD_CHUNK_BYTES
    )
    expect(uploadChunkEnd(UPLOAD_CHUNK_BYTES, UPLOAD_CHUNK_BYTES * 2 + 5)).toBe(
      UPLOAD_CHUNK_BYTES * 2
    )
    expect(
      uploadChunkEnd(UPLOAD_CHUNK_BYTES * 2, UPLOAD_CHUNK_BYTES * 2 + 5)
    ).toBe(UPLOAD_CHUNK_BYTES * 2 + 5)
  })

  it('groups pasted and typed codes into four-character blocks', () => {
    expect(groupTransferCode('abcd 1234-efgh 5678')).toBe('ABCD-1234-EFGH-5678')
    expect(groupTransferCode('ABCD-1234')).toBe('ABCD-1234')
    expect(groupTransferCode('ABCD-1234-EFGH-56789')).toBe(
      'ABCD-1234-EFGH-5678'
    )
  })

  it('runs async steps in order and stops after failure', async () => {
    const order: number[] = []
    await expect(
      sequential([
        async () => {
          order.push(1)
          return true
        },
        async () => {
          order.push(2)
          return false
        },
        async () => {
          order.push(3)
          return true
        },
      ])
    ).resolves.toBe(false)
    expect(order).toEqual([1, 2])
  })

  it('stops retrying after cancellation', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      retrying(3, async () => true, controller.signal)
    ).resolves.toBeNull()
  })
})
