import {
  applyGain,
  BLOCK_FRAMES,
  createOfflineMix,
  framesAt,
} from '@trimo/web-audio/offline'
import type { ExportJob } from './protocol.ts'
import { resolveRange } from './range.ts'
import { interleavePcm16, wavHeader } from './wav.ts'

const RATE = 48_000
const CHANNELS = 2
const US_PER_SECOND = 1_000_000

export async function writeWav(
  job: ExportJob,
  handle: FileSystemFileHandle,
  gain: number,
  signal: AbortSignal,
  progress: (timeUs: number, durationUs: number) => void
) {
  const range = resolveRange(job.timeline.durationUs, job.range)
  const duration = range.endUs - range.startUs
  const first = framesAt(range.startUs, RATE)
  const frames = Math.max(1, framesAt(duration, RATE))
  const mix = createOfflineMix(job.timeline, job.sources, RATE, signal)
  const left = new Float32Array(BLOCK_FRAMES)
  const right = new Float32Array(BLOCK_FRAMES)
  const pcm = new Int16Array(CHANNELS * BLOCK_FRAMES)
  const access = await handle.createSyncAccessHandle()
  try {
    access.truncate(0)
    let at = 0
    const write = (bytes: Uint8Array) => {
      if (access.write(bytes, { at }) !== bytes.length)
        throw new Error('Could not write export to storage')
      at += bytes.length
    }
    write(wavHeader(frames, RATE, CHANNELS))
    for (let done = 0; done < frames; done += BLOCK_FRAMES) {
      signal.throwIfAborted()
      const count = Math.min(BLOCK_FRAMES, frames - done)
      const l = left.subarray(0, count)
      const r = right.subarray(0, count)
      // oxlint-disable-next-line eslint/no-await-in-loop -- Blocks must be mixed in order.
      await mix.read(first + done, l, r)
      applyGain(l, r, gain)
      interleavePcm16(l, r, pcm)
      write(new Uint8Array(pcm.buffer, 0, count * CHANNELS * 2))
      progress(Math.round(((done + count) * US_PER_SECOND) / RATE), duration)
    }
    access.flush()
  } finally {
    mix.close()
    access.close()
  }
}
