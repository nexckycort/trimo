import { Schema } from 'effect'
import { output } from './config'

const number = Schema.NullOr(Schema.Number)
const metrics = Schema.decodeUnknownSync(
  Schema.Struct({
    captureStartEpochMs: Schema.optional(Schema.Number),
    take: Schema.optional(
      Schema.Struct({
        interactiveMs: Schema.Number,
        playheadMs: Schema.Number,
        proxiesSeconds: Schema.Number,
        exportStartMs: Schema.Number,
        exportDoneMs: Schema.Number,
        timelineSeconds: Schema.Number,
        elapsedSeconds: Schema.Number,
        realtime: Schema.Number,
        resolution: Schema.Literals(['4K', '1080p']),
      })
    ),
    throttle: Schema.Number,
    events: Schema.Array(
      Schema.Struct({ label: Schema.String, epochMs: Schema.Number })
    ),
    samples: Schema.Array(
      Schema.Struct({
        epochMs: Schema.Number,
        frames: Schema.Number,
        fps: number,
        cpuPercent: number,
        gpuPercent: number,
        tabPssBytes: number,
      })
    ),
    failure: Schema.optional(Schema.String),
  })
)(await Bun.file(`${output}/metrics.json`).json())

if (!metrics.take || !metrics.captureStartEpochMs || metrics.failure)
  throw new Error('A complete recording and metrics.json are required')

export const take = metrics.take
export const throttle = metrics.throttle
export const samples = metrics.samples
export const captureStart = metrics.captureStartEpochMs

export const captureSeconds = (epochMs: number) =>
  (epochMs - captureStart) / 1000

export const at = (label: string) => {
  const event = metrics.events.find((item) => item.label === label)
  if (!event) throw new Error(`Missing marker: ${label}`)
  return captureSeconds(event.epochMs)
}

export const readout = (seconds: number) => {
  const epochMs = captureStart + seconds * 1000
  const recent = samples.filter(
    (sample) => sample.epochMs <= epochMs && sample.epochMs > epochMs - 1000
  )
  const counted = recent.slice(1)
  const span = (recent.at(-1)?.epochMs ?? 0) - (recent[0]?.epochMs ?? 0)
  return {
    fps:
      span > 0
        ? (counted.reduce((total, sample) => total + sample.frames, 0) * 1000) /
          span
        : null,
    cpuPercent: mean(recent.map((sample) => sample.cpuPercent)),
    gpuPercent: mean(recent.map((sample) => sample.gpuPercent)),
    tabPssBytes:
      samples.findLast(
        (sample) => sample.epochMs <= epochMs && sample.tabPssBytes !== null
      )?.tabPssBytes ?? null,
  }
}

const mean = (values: (number | null)[]) => {
  const known = values.filter((value) => value !== null)
  return known.length
    ? known.reduce((total, value) => total + value, 0) / known.length
    : null
}

export const series = (
  key: 'fps' | 'cpuPercent' | 'gpuPercent' | 'tabPssBytes',
  from: string,
  to: string
) => {
  const start = captureStart + at(from) * 1000
  const end = captureStart + at(to) * 1000
  return samples
    .filter((sample) => sample.epochMs > start && sample.epochMs <= end)
    .flatMap((sample) => (sample[key] === null ? [] : [sample[key]]))
}

export const stats = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    min: sorted[0] ?? null,
    median: sorted[Math.floor(sorted.length / 2)] ?? null,
    max: sorted.at(-1) ?? null,
  }
}
