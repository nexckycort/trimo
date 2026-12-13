import { Option, Schema } from 'effect'
import type { CaptionCue } from './captions.ts'
import { US_PER_SECOND } from './time.ts'

export const MAX_SUBTITLE_BYTES = 1024 * 1024
const MAX_CUES = 5000

const TIME = String.raw`((?:\d+:)?[0-5]?\d:[0-5]\d[.,]\d{1,3})`
const TIMING = new RegExp(
  String.raw`^\s*${TIME}\s*-->\s*${TIME}(?:[ \t]+[^\n]*)?$`
)
const VTT_HEADER = /^WEBVTT(?:[ \t]|$)/
const VTT_METADATA = /^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/

const Microseconds = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })
)
const decodeCue = Schema.decodeUnknownOption(
  Schema.Struct({
    text: Schema.String,
    startUs: Microseconds,
    endUs: Microseconds,
  })
)

export const parseSubtitles = (source: string): CaptionCue[] => {
  if (source.length > MAX_SUBTITLE_BYTES) return []
  const blocks = source
    .trim()
    .replace(/\r\n?/g, '\n')
    .split(/\n(?:[ \t]*\n)+/)
  const vtt = VTT_HEADER.test(blocks[0]?.split('\n', 1)[0] ?? '')
  const cues = (vtt ? blocks.slice(1) : blocks).flatMap((block) =>
    cueOf(block, vtt)
  )
  return cues.length <= MAX_CUES
    ? cues.sort((a, b) => a.startUs - b.startUs)
    : []
}

const cueOf = (block: string, vtt: boolean): CaptionCue[] => {
  const lines = block.trim().split('\n')
  const first = lines[0] ?? ''
  if (vtt && VTT_METADATA.test(first.trim())) return []
  const at = first.includes('-->') ? 0 : 1
  const timing = TIMING.exec(lines[at] ?? '')
  if (!timing) return []
  const startUs = timeUs(timing[1]!)
  const endUs = timeUs(timing[2]!)
  const text = lines
    .slice(at + 1)
    .map(cleanLine)
    .join('\n')
    .trim()
  if (text === '' || endUs <= startUs) return []
  return Option.match(decodeCue({ text, startUs, endUs }), {
    onNone: () => [],
    onSome: (cue) => [cue],
  })
}

const timeUs = (value: string) => {
  const [seconds = '0', ...rest] = value.replace(',', '.').split(':').reverse()
  const [whole = '0', fraction = ''] = seconds.split('.')
  const minutes = rest.reduce(
    (total, part, index) => total + Number(part) * 60 ** (index + 1),
    0
  )
  return (
    (minutes + Number(whole)) * US_PER_SECOND + Number(fraction.padEnd(6, '0'))
  )
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
  '&lrm;': '\u200e',
  '&rlm;': '\u200f',
}

const cleanLine = (line: string) =>
  line
    .replace(/<[^<>]*>|\{\\[^{}]*\}/g, '')
    .replace(
      /&(?:amp|lt|gt|nbsp|lrm|rlm);/g,
      (entity) => ENTITIES[entity] ?? entity
    )
    .trim()
