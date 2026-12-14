import { FrameStream } from './decode.ts'
import type { KeyedMedia } from './protocol.ts'
import { needsSeek, pickStream } from './scheduling.ts'

const MAX_STREAMS = 8

export const createStreamPool = (
  wake: () => void,
  onError: (error: unknown) => void
) => {
  const streams: FrameStream[] = []
  const failed = new Set<string>()
  let tick = 0
  let following = false

  const weight = () =>
    streams.reduce((total, stream) => total + stream.weight, 0)
  const remove = (stream: FrameStream) => {
    const index = streams.indexOf(stream)
    if (index >= 0) streams.splice(index, 1)
    stream.close()
  }
  const evict = () => {
    let idle: FrameStream | undefined
    for (const stream of streams) {
      if (stream.usedAt >= tick) continue
      if (!idle || stream.usedAt < idle.usedAt) idle = stream
    }
    if (!idle) return false
    remove(idle)
    return true
  }

  return {
    beginTick(continuousPlayback: boolean) {
      tick++
      following = continuousPlayback
    },
    endTick() {
      while (weight() > MAX_STREAMS && evict()) continue
    },
    acquire(source: KeyedMedia, targetUs: number, prefetch = false) {
      if (failed.has(source.key)) return undefined
      const found = streams[pickStream(streams, source.key, targetUs, tick)]
      if (found) {
        if (needsSeek(found, targetUs))
          found.seek(targetUs, following && !prefetch)
        found.usedAt = tick
        return found
      }
      if (weight() >= MAX_STREAMS && !evict() && prefetch) return undefined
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
