import { Option, Schema } from 'effect'
import type { CaptionSegment } from './captions.ts'

type SpeechSource = {
  uri: string
  inUs: number
  outUs: number
  offsetUs: number
  speed?: number
}

const SpeechRun = Schema.Struct({
  settings: Schema.String,
  inUs: Schema.Int,
  outUs: Schema.Int,
  segments: Schema.Array(
    Schema.Struct({
      text: Schema.String,
      startUs: Schema.Int,
      endUs: Schema.Int,
      words: Schema.Array(
        Schema.Struct({
          text: Schema.String,
          startUs: Schema.Int,
          endUs: Schema.Int,
          exactEndUs: Schema.optionalKey(Schema.Int),
        })
      ),
    })
  ),
})

export type SpeechRun = typeof SpeechRun.Type

const SpeechFile = Schema.Struct({
  media: Schema.String,
  runs: Schema.Array(SpeechRun),
})

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(SpeechFile))

const MAX_SAVED_WORDS = 20_000
const SPACING_US = 60_000_000

export const speechFileName = (assetId: string) => `${assetId}.v1.speech`

export const encodeSpeechRuns = (media: string, runs: readonly SpeechRun[]) =>
  JSON.stringify({ media, runs })

export const decodeSpeechRuns = (
  json: string,
  media: string
): readonly SpeechRun[] => {
  const file = Option.getOrNull(decode(json))
  return file?.media === media ? file.runs : []
}

type SpeechRequest<Source extends SpeechSource> = {
  sources: readonly Source[]
  settings: string
  fresh?: boolean
  load: (source: Source) => Promise<readonly SpeechRun[]>
  save: (source: Source, runs: readonly SpeechRun[]) => void
  listen: (sources: Source[]) => Promise<readonly CaptionSegment[] | null>
}

export const recognizeSpeech = async <Source extends SpeechSource>(
  request: SpeechRequest<Source>
): Promise<CaptionSegment[] | null> => {
  const media = Array.from(
    new Map(request.sources.map((source) => [source.uri, source])).values()
  )
  const saved = new Map(
    await Promise.all(
      media.map(
        async (source) => [source.uri, await request.load(source)] as const
      )
    )
  )
  const known = request.sources.map((source) =>
    request.fresh
      ? null
      : recallSpeech(saved.get(source.uri) ?? [], request.settings, source)
  )
  const gaps = request.sources.flatMap((_, at) => (known[at] ? [] : [at]))
  const missing = spaced(gaps.map((at) => request.sources[at]!))
  const segments = missing.length > 0 ? await request.listen(missing) : []
  if (!segments) return null
  const heard = missing.map((source) =>
    speechRun(request.settings, source, segments)
  )
  if (segments.length > 0)
    media.forEach((source) => {
      const runs = heard.filter((_, at) => missing[at]!.uri === source.uri)
      if (runs.length > 0)
        request.save(source, rememberSpeech(saved.get(source.uri) ?? [], runs))
    })
  return request.sources.flatMap(
    (source, at) =>
      known[at] ?? placed(heard[gaps.indexOf(at)]!.segments, source)
  )
}

export const recallSpeech = (
  runs: readonly SpeechRun[],
  settings: string,
  source: Omit<SpeechSource, 'uri'>
): CaptionSegment[] | null => {
  const same = runs.filter((run) => run.settings === settings)
  const exact = same.find(
    (run) => run.inUs === source.inUs && run.outUs === source.outUs
  )
  if (exact) return placed(exact.segments, source)
  const wider = same.find(
    (run) => run.inUs <= source.inUs && run.outUs >= source.outUs
  )
  const part = wider && within(wider.segments, source)
  return part ? placed(part, source) : null
}

export const rememberSpeech = (
  saved: readonly SpeechRun[],
  heard: readonly SpeechRun[]
): SpeechRun[] => {
  const replaced = new Set(heard.map(runKey))
  const room = { words: MAX_SAVED_WORDS }
  return [
    ...heard,
    ...saved.filter((run) => !replaced.has(runKey(run))),
  ].filter((run, at) => {
    room.words -= run.segments.reduce(
      (total, segment) => total + segment.words.length,
      1
    )
    return at < heard.length || room.words >= 0
  })
}

const runKey = (run: SpeechRun) =>
  JSON.stringify([run.settings, run.inUs, run.outUs])

const spaced = <Source extends SpeechSource>(sources: readonly Source[]) => {
  const next = { offsetUs: 0 }
  return sources.map((source) => {
    const offsetUs = next.offsetUs
    next.offsetUs += source.outUs - source.inUs + SPACING_US
    return { ...source, offsetUs }
  })
}

const speechRun = (
  settings: string,
  source: SpeechSource,
  segments: readonly CaptionSegment[]
): SpeechRun => {
  const endUs = source.offsetUs + source.outUs - source.inUs + SPACING_US
  return {
    settings,
    inUs: source.inUs,
    outUs: source.outUs,
    segments: retimed(
      segments.filter(
        (segment) =>
          segment.startUs >= source.offsetUs && segment.startUs < endUs
      ),
      (timeUs) => timeUs + source.inUs - source.offsetUs
    ),
  }
}

const within = (
  segments: readonly CaptionSegment[],
  range: { inUs: number; outUs: number }
) => {
  const touched = segments.filter(
    (segment) => segment.startUs < range.outUs && segment.endUs > range.inUs
  )
  if (touched.some((segment) => segment.words.length === 0)) return null
  return touched.flatMap((segment) => {
    const words = segment.words.flatMap((word) =>
      word.startUs >= range.inUs && word.startUs < range.outUs
        ? {
            ...word,
            endUs: Math.min(word.endUs, range.outUs),
            ...(word.exactEndUs !== undefined && {
              exactEndUs: Math.min(word.exactEndUs, range.outUs),
            }),
          }
        : []
    )
    const first = words[0]
    if (!first) return []
    return {
      text: words.map((word) => word.text).join(' '),
      startUs: first.startUs,
      endUs: words.at(-1)!.endUs,
      words,
    }
  })
}

const placed = (
  segments: readonly CaptionSegment[],
  source: Omit<SpeechSource, 'uri'>
) =>
  retimed(
    segments,
    (timeUs) =>
      source.offsetUs + Math.round((timeUs - source.inUs) / (source.speed ?? 1))
  )

const retimed = (
  segments: readonly CaptionSegment[],
  at: (timeUs: number) => number
): CaptionSegment[] =>
  segments.map((segment) => ({
    ...segment,
    startUs: at(segment.startUs),
    endUs: at(segment.endUs),
    words: segment.words.map((word) => ({
      ...word,
      startUs: at(word.startUs),
      endUs: at(word.endUs),
      ...(word.exactEndUs !== undefined && {
        exactEndUs: at(word.exactEndUs),
      }),
    })),
  }))
