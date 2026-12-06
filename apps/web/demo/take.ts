import { Schema } from 'effect'
import { output } from './config'

const metrics = Schema.decodeUnknownSync(
  Schema.Struct({
    captureStartEpochMs: Schema.optional(Schema.Number),
    take: Schema.optional(
      Schema.NullOr(
        Schema.Struct({
          timelineSeconds: Schema.Number,
          resolution: Schema.Literals(['4K', '1080p']),
        })
      )
    ),
    events: Schema.Array(
      Schema.Struct({ label: Schema.String, epochMs: Schema.Number })
    ),
    samples: Schema.Array(
      Schema.Struct({
        epochMs: Schema.Number,
        fps: Schema.NullOr(Schema.Number),
      })
    ),
    failure: Schema.optional(Schema.String),
  })
)(await Bun.file(`${output}/metrics.json`).json())

if (!metrics.take || !metrics.captureStartEpochMs || metrics.failure)
  throw new Error('A complete recording and metrics.json are required')

const captureStart = metrics.captureStartEpochMs
const captureSeconds = (epochMs: number) => (epochMs - captureStart) / 1000

export const take = metrics.take

export const at = (label: string, nth = 0) => {
  const event = metrics.events.filter((item) => item.label === label)[nth]
  if (!event) throw new Error(`Missing marker: ${label} #${nth}`)
  return captureSeconds(event.epochMs)
}

export const keys = metrics.events.flatMap((event) => {
  if (!event.label.startsWith('key:')) return []
  const [key = '', action = ''] = event.label.slice(4).split('|')
  return [{ key, action, seconds: captureSeconds(event.epochMs) }]
})

export const fps = (from: string, to: string) => {
  const start = captureStart + at(from) * 1000
  const end = captureStart + at(to) * 1000
  const values = metrics.samples
    .filter((sample) => sample.epochMs > start && sample.epochMs <= end)
    .flatMap((sample) => (sample.fps === null ? [] : [sample.fps]))
    .sort((a, b) => a - b)
  return {
    median: values[Math.floor(values.length / 2)] ?? 0,
    low: values[Math.floor(values.length / 10)] ?? 0,
  }
}
