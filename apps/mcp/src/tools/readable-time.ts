import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'

const timingFields = new Set([
  'atUs',
  'timeUs',
  'timesUs',
  'startUs',
  'sourceStartUs',
  'endUs',
  'inUs',
  'outUs',
  'durationUs',
  'fadeInUs',
  'fadeOutUs',
  'deltaUs',
  'offsetUs',
  'minSilenceUs',
  'paddingUs',
  'toleranceUs',
  'attackUs',
  'releaseUs',
  'add',
])
const reference = /^(playhead|end|cut:\d+|beat:\d+)([+-].+)?$/i
const seconds =
  /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?$/i
const timecode = /^(?:(\d+):)?(\d{1,2}):([0-5]\d(?:\.\d+)?)$/
const frames = /^(\d+)f(?:@(\d+(?:\.\d+)?))?$/i
const frameTimecode = /^(\d+):([0-5]\d):([0-5]\d):(\d+)(?:@(\d+(?:\.\d+)?))?$/
const TimeState = Schema.Struct({
  revision: Schema.Int,
  playheadUs: Schema.Int,
  project: Schema.NullOr(
    Schema.Struct({
      durationUs: Schema.Int,
      canvas: Schema.Struct({ fps: Schema.Number }),
      clips: Schema.Array(Schema.Struct({ startUs: Schema.Int })),
      markers: Schema.Array(Schema.Int),
    })
  ),
})
export const readableTimeUs = (
  input: string,
  state?: typeof TimeState.Type,
  sourceFps?: number
): number => {
  const value = input.trim().toLowerCase()
  const anchored = value.match(reference)
  if (anchored) {
    const anchor = anchored[1]
    const index = Number(anchor?.split(':')[1]) - 1
    const base =
      anchor === 'playhead'
        ? state?.playheadUs
        : anchor === 'end'
          ? state?.project?.durationUs
          : anchor?.startsWith('cut:')
            ? state?.project?.clips[index + 1]?.startUs
            : state?.project?.markers.slice().sort((a, b) => a - b)[index]
    if (base === undefined || index === -1)
      throw new AgentError(
        'bad_request',
        `Time reference is unavailable: ${anchor}`
      )
    return checkedTime(
      base + (anchored[2] ? durationUs(anchored[2], sourceFps) : 0),
      input
    )
  }
  return checkedTime(durationUs(value, sourceFps), input)
}

const durationUs = (value: string, sourceFps?: number) => {
  const sign = value.startsWith('-') ? -1 : 1
  const unsigned = value.replace(/^[+-]/, '')
  const frameCount = unsigned.match(frames)
  const codeFrames = unsigned.match(frameTimecode)
  if (frameCount || codeFrames) {
    const fps = Number(frameCount?.[2] ?? codeFrames?.[5] ?? sourceFps)
    const count = Number(frameCount?.[1] ?? codeFrames?.[4])
    if (!(fps > 0 && fps <= 120) || (codeFrames && count >= Math.ceil(fps)))
      throw new AgentError(
        'bad_request',
        `Invalid frame time: ${value}. Specify a rate such as 48f@24.`
      )
    const wholeSeconds = codeFrames
      ? Number(codeFrames[1]) * 3600 +
        Number(codeFrames[2]) * 60 +
        Number(codeFrames[3])
      : 0
    return sign * (wholeSeconds + count / fps) * 1_000_000
  }
  const clock = unsigned.match(timecode)
  if (clock && (!clock[1] || Number(clock[2]) < 60))
    return (
      sign *
      (Number(clock[1] ?? 0) * 3600 +
        Number(clock[2]) * 60 +
        Number(clock[3])) *
      1_000_000
    )
  const units = unsigned.match(seconds)
  if (units && unsigned.length > 0)
    return (
      sign *
      ((Number(units[1] ?? 0) * 3600 +
        Number(units[2] ?? 0) * 60 +
        Number(units[3] ?? 0)) *
        1_000_000 +
        Number(units[4] ?? 0) * 1000)
    )
  throw new AgentError(
    'bad_request',
    `Invalid time: ${value}. Use 2.5s, 1m30s, 00:01:30.500 or 48f@24.`
  )
}

const checkedTime = (timeUs: number, input: string) => {
  const rounded = Math.round(timeUs)
  if (!Number.isSafeInteger(rounded))
    throw new AgentError(
      'bad_request',
      `Time is outside the supported range: ${input}`
    )
  return rounded
}

const visit = (
  input: unknown,
  convert: (value: string) => unknown,
  timing = false
): unknown => {
  if (typeof input === 'string' && timing) return convert(input)
  if (Array.isArray(input))
    return input.map((item) => visit(item, convert, timing))
  if (typeof input !== 'object' || input === null) return input
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      visit(value, convert, timingFields.has(key)),
    ])
  )
}

export const normalizeTimes = async (
  input: Record<string, unknown>,
  session: Pick<ReturnType<typeof createSession>, 'call'>,
  signal: AbortSignal
) => {
  const expressions: string[] = []
  visit(input, (value) => expressions.push(value))
  if (expressions.length === 0) return input
  const state = expressions.some(needsTimeline)
    ? Schema.decodeUnknownSync(TimeState)(
        await session.call('state.get', {}, { signal })
      )
    : undefined
  const normalized = visit(input, (value) =>
    readableTimeUs(value, state, state?.project?.canvas.fps)
  )
  const result = Schema.decodeUnknownSync(
    Schema.Record(Schema.String, Schema.Unknown)
  )(normalized)
  return state && result.ifRevision === undefined
    ? { ...result, ifRevision: state.revision }
    : result
}

const needsTimeline = (value: string) => {
  const time = value.trim()
  const unsigned = time.replace(/^[+-]/, '')
  return (
    reference.test(time) ||
    (!time.includes('@') &&
      (frames.test(unsigned) || frameTimecode.test(unsigned)))
  )
}

const notation = {
  type: 'string',
  description:
    'Time expression such as 2.5s, 1m30s, 00:01:30.500, 48f@24, playhead, end-1s, cut:1 or beat:1.',
}

export const withReadableTimeSchema = (
  input: unknown,
  timing = false
): unknown => {
  if (Array.isArray(input))
    return input.map((value) => withReadableTimeSchema(value, timing))
  if (typeof input !== 'object' || input === null) return input
  if (
    timing &&
    'type' in input &&
    (input.type === 'integer' || input.type === 'number')
  )
    return { anyOf: [input, notation] }
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      withReadableTimeSchema(
        value,
        key === 'items' ? timing : timingFields.has(key)
      ),
    ])
  )
}
