import {
  type CaptionSegment,
  type CaptionSource,
  US_PER_SECOND,
} from '@trimo/core'

export type WhisperChunk = {
  text: string
  timestamp: readonly [number, number | null]
}

export const toCaptionSegment = (
  chunks: readonly WhisperChunk[],
  source: Pick<CaptionSource, 'inUs' | 'outUs' | 'offsetUs'>,
  exactWordEnds = false
): CaptionSegment | null => {
  const endUs = source.offsetUs + source.outUs - source.inUs
  const at = (seconds: number) =>
    Math.min(
      endUs,
      source.offsetUs + Math.max(0, Math.round(seconds * US_PER_SECOND))
    )
  const words = chunks.flatMap((chunk, index) => {
    const text = chunk.text.trim()
    if (text === '') return []
    const start = at(chunk.timestamp[0])
    if (start >= endUs) return []
    if (exactWordEnds && chunk.timestamp[1] === null)
      return [{ text, startUs: start, endUs: start }]
    const end = at(
      chunk.timestamp[1] ?? chunks[index + 1]?.timestamp[0] ?? Infinity
    )
    return [{ text, startUs: start, endUs: end }]
  })
  const first = words[0]
  const last = words.at(-1)
  if (!first || !last) return null
  return {
    text: words.map((word) => word.text).join(' '),
    startUs: first.startUs,
    endUs: last.endUs,
    words,
  }
}

export const whisperChunkCount = (
  samples: number,
  rate: number,
  chunkSeconds: number,
  strideSeconds: number
) => {
  const window = rate * chunkSeconds
  const jump = window - 2 * rate * strideSeconds
  if (samples <= window) return 1
  return 1 + Math.ceil((samples - window) / jump)
}
