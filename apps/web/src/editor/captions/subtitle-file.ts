import { type CaptionCue, US_PER_SECOND } from '@trimo/core'

export const parseSubtitles = (source: string): CaptionCue[] =>
  source
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .flatMap(cueOf)
    .sort((a, b) => a.startUs - b.startUs)

const cueOf = (block: string): CaptionCue[] => {
  const lines = block.split('\n').filter((line) => line.trim() !== '')
  const at = lines.findIndex((line) => line.includes('-->'))
  const timing = TIMING.exec(lines[at] ?? '')
  if (!timing) return []
  const startUs = timeUs(timing[1]!)
  const endUs = timeUs(timing[2]!)
  const text = lines
    .slice(at + 1)
    .map(cleanLine)
    .filter((line) => line !== '')
    .join('\n')
  if (text === '' || endUs <= startUs) return []
  return [{ text, startUs, endUs }]
}

const TIME = String.raw`((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})`
const TIMING = new RegExp(String.raw`^\s*${TIME}\s*-->\s*${TIME}`)

const timeUs = (value: string) => {
  const [seconds = '0', ...rest] = value.replace(',', '.').split(':').reverse()
  const whole = rest.reduce(
    (total, part, index) => total + Number(part) * 60 ** (index + 1),
    0
  )
  return Math.round((whole + Number(seconds)) * US_PER_SECOND)
}

const cleanLine = (line: string) =>
  CLEANUPS.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    line
  ).trim()

const CLEANUPS = [
  [/<[^>]*>/g, ''],
  [/\{\\[^}]*\}/g, ''],
  [/&amp;/g, '&'],
  [/&lt;/g, '<'],
  [/&gt;/g, '>'],
  [/&nbsp;/g, ' '],
  [/\s+/g, ' '],
] as const
