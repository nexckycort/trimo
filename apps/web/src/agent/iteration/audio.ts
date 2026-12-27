import { AgentError } from '@trimo/agent'
import { toEngineTimeline, type Project } from '@trimo/core'
import { createOnsetDetector } from '@/editor/beats/onset'
import { originalSources } from '@/export/export-settings'
import type { AgentCommandContext } from '../dispatch'
import type { TimeRange } from './math'

const RATE = 48000
const frequencies = [60, 120, 250, 500, 1000, 2000, 4000, 8000, 12000, 16000]
export async function inspectAudio(
  project: Project,
  range: TimeRange,
  context: AgentCommandContext
) {
  if (range.endUs - range.startUs > 120_000_000)
    throw new AgentError(
      'bad_request',
      'Audio inspection is limited to 120 seconds per call'
    )
  const timeline = toEngineTimeline(project)
  const [engine, sources] = await Promise.all([
    import('@trimo/web-engine'),
    originalSources(timeline),
  ])
  const mix = engine.createOfflineMix(timeline, sources, RATE, context.signal)
  const start = engine.framesAt(range.startUs, RATE),
    end = engine.framesAt(range.endUs, RATE)
  const onset = createOnsetDetector(),
    left = new Float32Array(engine.BLOCK_FRAMES),
    right = new Float32Array(engine.BLOCK_FRAMES),
    stereo = new Float32Array(engine.BLOCK_FRAMES * 2),
    mono = new Float32Array(engine.BLOCK_FRAMES)
  const bins: { startUs: number; endUs: number; peak: number; rms: number }[] =
    []
  let peak = 0,
    energy = 0,
    total = 0,
    binPeak = 0,
    binEnergy = 0,
    binCount = 0,
    binStart = start,
    clipped = 0
  const binSize = Math.max(
    1,
    Math.ceil(
      (end - start) /
        Math.min(480, Math.max(1, Math.ceil((end - start) / 4800)))
    )
  )
  const bandEnergy = frequencies.map(() => 0)
  let bandWindows = 0
  const time = (frame: number) => Math.round((frame * 1e6) / RATE)
  try {
    for (let pos = start; pos < end; pos += engine.BLOCK_FRAMES) {
      context.signal.throwIfAborted()
      const n = Math.min(engine.BLOCK_FRAMES, end - pos),
        l = left.subarray(0, n),
        r = right.subarray(0, n)
      // oxlint-disable-next-line eslint/no-await-in-loop -- the mixer reads one block at a time to keep memory flat.
      await mix.read(pos, l, r)
      for (let i = 0; i < n; i++) {
        const a = l[i]!,
          b = r[i]!,
          p = Math.max(Math.abs(a), Math.abs(b)),
          e = (a * a + b * b) / 2
        stereo[2 * i] = a
        stereo[2 * i + 1] = b
        mono[i] = (a + b) / 2
        peak = Math.max(peak, p)
        energy += e
        total++
        if (p >= 0.999) clipped++
        binPeak = Math.max(binPeak, p)
        binEnergy += e
        binCount++
        if (binCount >= binSize || pos + i + 1 === end) {
          bins.push({
            startUs: time(binStart),
            endUs: time(pos + i + 1),
            peak: binPeak,
            rms: Math.sqrt(binEnergy / binCount),
          })
          binStart = pos + i + 1
          binPeak = 0
          binEnergy = 0
          binCount = 0
        }
      }
      onset.add(stereo.subarray(0, n * 2), 2, RATE, time(pos))
      if (
        n >= 256 &&
        Math.floor((pos - start) / engine.BLOCK_FRAMES) % 5 === 0
      ) {
        frequencies.forEach((f, k) => {
          let re = 0,
            im = 0
          for (let i = 0; i < n; i++) {
            const v =
                mono[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))),
              a = (2 * Math.PI * f * i) / RATE
            re += v * Math.cos(a)
            im += v * Math.sin(a)
          }
          bandEnergy[k]! += (re * re + im * im) / (n * n)
        })
        bandWindows++
      }
      if (Math.floor((pos - start) / engine.BLOCK_FRAMES) % 32 === 0) {
        context.progress(
          (pos - start) / Math.max(1, end - start),
          'Analyzing mixed audio'
        )
        // oxlint-disable-next-line eslint/no-await-in-loop -- yields to the UI thread between batches of blocks.
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
  } finally {
    mix.close()
  }
  return {
    range,
    sampleRate: RATE,
    peak,
    rms: Math.sqrt(energy / Math.max(1, total)),
    nearFullScaleFraction: clipped / Math.max(1, total),
    bins,
    silences: bins
      .filter((b) => b.rms < 0.00316)
      .map(({ startUs, endUs }) => ({ startUs, endUs })),
    beatsUs: onset.beatsUs,
    frequencySamples: frequencies.map((hz, i) => ({
      hz,
      energy: bandEnergy[i]! / Math.max(1, bandWindows),
    })),
    note: 'Mixed project audio after the mixer limiter; beats are estimated onsets; frequency values are sampled DFT magnitudes, not full-band energy.',
  }
}
