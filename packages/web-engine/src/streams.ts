import { FrameStream } from './decode.ts'
import type { KeyedMedia } from './protocol.ts'
import { needsSeek, pickStream } from './scheduling.ts'

const MAX_STREAMS = 4

export const createStreamPool = (
  wake: () => void,
  onError: (error: unknown) => void
) => {
  const streams: FrameStream[] = []
  const failed = new Set<string>()
  let tick = 0

  const remove = (stream: FrameStream) => {
    const index = streams.indexOf(stream)
    if (index >= 0) streams.splice(index, 1)
    stream.close()
  }
  const evict = (keep: FrameStream | undefined) => {
    let idle: FrameStream | undefined
    for (const stream of streams) {
      if (stream === keep || stream.usedAt >= tick) continue
      if (!idle || stream.usedAt < idle.usedAt) idle = stream
    }
    if (idle) remove(idle)
  }

  return {
    beginTick() {
      tick++
    },
    acquire(source: KeyedMedia, targetUs: number, skip?: FrameStream) {
      if (failed.has(source.key)) return undefined
      const found = streams[pickStream(streams, source.key, targetUs, skip)]
      if (found) {
        if (needsSeek(found, targetUs)) found.seek(targetUs)
        found.usedAt = tick
        return found
      }
      if (streams.length >= MAX_STREAMS) evict(skip)
      const stream: FrameStream = new FrameStream(
        source,
        targetUs,
        wake,
        (error) => {
          failed.add(source.key)
          remove(stream)
          onError(error)
          wake()
        }
      )
      stream.usedAt = tick
      streams.push(stream)
      return stream
    },
    retain(keys: ReadonlySet<string>) {
      streams.filter((stream) => !keys.has(stream.source)).forEach(remove)
      failed.forEach((key) => {
        if (!keys.has(key)) failed.delete(key)
      })
    },
    clear() {
      streams.splice(0).forEach((stream) => stream.close())
      failed.clear()
    },
    stats: () => ({
      streams: streams.length,
      frames: streams.reduce((total, stream) => total + stream.heldFrames, 0),
      frameBytes: streams.reduce(
        (total, stream) => total + stream.heldBytes,
        0
      ),
    }),
  }
}
