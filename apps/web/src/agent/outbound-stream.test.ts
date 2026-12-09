import { describe, expect, it } from 'bun:test'
import { CHUNK_BYTES, decodeFrame, WINDOW_BYTES } from '@trimo/agent'
import { createOutboundStreams } from './outbound-stream'

describe('outbound media streams', () => {
  it('sends byte-exact chunks under the credit window', async () => {
    const controls: Record<string, unknown>[] = []
    const frames: Uint8Array[] = []
    const progress: number[] = []
    const streams = createOutboundStreams((data) => {
      if (typeof data === 'string') controls.push(JSON.parse(data))
      else frames.push(data)
    }, CHUNK_BYTES)
    const bytes = new Uint8Array(5 * CHUNK_BYTES).fill(7)
    const controller = new AbortController()
    const sending = streams.sendFile(
      'request-a',
      new Blob([bytes]),
      'video.mp4',
      'video/mp4',
      controller.signal,
      (fraction) => progress.push(fraction)
    )
    await waitForFrames(frames, 1)
    await Bun.sleep(5)
    expect(frames).toHaveLength(1)
    const acknowledgeChunk = async (index: number): Promise<void> => {
      if (index >= 5) return
      streams.acknowledge(1, index * CHUNK_BYTES)
      await waitForFrames(frames, index + 1)
      await acknowledgeChunk(index + 1)
    }
    await acknowledgeChunk(1)
    await expect(sending).resolves.toEqual({ stream: 1, bytes: bytes.length })
    expect(frames).toHaveLength(5)
    expect(
      Buffer.concat(
        frames.map((frame) => Buffer.from(decodeFrame(frame).payload))
      )
    ).toEqual(Buffer.from(bytes))
    expect(controls).toEqual([
      {
        type: 'stream.open',
        id: 'request-a',
        stream: 1,
        name: 'video.mp4',
        mime: 'video/mp4',
        size: bytes.length,
      },
      { type: 'stream.end', stream: 1 },
    ])
    expect(progress.at(-1)).toBe(1)
    expect(WINDOW_BYTES).toBe(CHUNK_BYTES * 8)
  })

  it('aborts an active stream when the request is cancelled', async () => {
    const controls: Record<string, unknown>[] = []
    const frames: Uint8Array[] = []
    const streams = createOutboundStreams((data) => {
      if (typeof data === 'string') controls.push(JSON.parse(data))
      else frames.push(data)
    }, CHUNK_BYTES)
    const controller = new AbortController()
    const sending = streams.sendFile(
      'request-b',
      new Blob([new Uint8Array(2 * CHUNK_BYTES)]),
      'video.mp4',
      'video/mp4',
      controller.signal,
      () => undefined
    )
    await waitForFrames(frames, 1)
    controller.abort()
    await expect(sending).rejects.toThrow('Stream cancelled')
    expect(controls.at(-1)).toMatchObject({ type: 'stream.abort', stream: 1 })
  })
})

const waitForFrames = (frames: readonly Uint8Array[], count: number) =>
  frames.length >= count
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        const check = () => {
          if (frames.length >= count) resolve()
          else setTimeout(check, 1)
        }
        check()
      })
