import { MAX_SPAN_SCALE, MIN_SPAN_SCALE, type TextSpan } from './project.ts'
import { clamp } from './timeline.ts'

export type SpanStyle = {
  font?: string | null
  color?: string | null
  sizeScale?: number | null
}

export type WordRange = { start: number; end: number; word: string }

type CharStyle = Omit<TextSpan, 'start' | 'end'>

export const wordRanges = (text: string): WordRange[] =>
  [...text.matchAll(/\S+/g)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    word: match[0],
  }))

export const styleSpans = (
  text: string,
  spans: readonly TextSpan[],
  start: number,
  end: number,
  style: SpanStyle
): TextSpan[] => {
  const from = clamp(Math.round(start), 0, text.length)
  const to = clamp(Math.round(end), from, text.length)
  return runs(
    charStyles(text.length, spans).map((current, index) =>
      index >= from && index < to ? patched(current, style) : current
    )
  )
}

export const spanStyleAt = (
  spans: readonly TextSpan[],
  start: number,
  end: number
): CharStyle => {
  const styles = charStyles(end, spans).slice(start)
  const first = styles[0] ?? {}
  return {
    ...(styles.every((style) => style.font === first.font) && first.font
      ? { font: first.font }
      : {}),
    ...(styles.every((style) => style.color === first.color) && first.color
      ? { color: first.color }
      : {}),
    ...(styles.every((style) => style.sizeScale === first.sizeScale) &&
    first.sizeScale
      ? { sizeScale: first.sizeScale }
      : {}),
  }
}

export const remapSpans = (
  previous: string,
  next: string,
  spans: readonly TextSpan[]
): TextSpan[] => {
  if (spans.length === 0 || previous === next) return [...spans]
  const styles = charStyles(previous.length, spans)
  const before = wordRanges(previous)
  const after = wordRanges(next)
  const pairs = wordPairs(
    before.map((word) => wordKey(word.word)),
    after.map((word) => wordKey(word.word))
  )
  const words = after.flatMap((word, index) => {
    const source = before[pairs[index] ?? -1]
    if (!source) return []
    return remapWord(
      source.word,
      word.word,
      styles.slice(source.start, source.end)
    ).map((style, offset) => ({ index: word.start + offset, style }))
  })
  const mapped = new Map(words.map((entry) => [entry.index, entry.style]))
  return runs(
    Array.from({ length: next.length }, (_, index) => {
      const own = mapped.get(index)
      if (own) return own
      const left = after.findLast((word) => word.end <= index)
      const right = after.find((word) => word.start > index)
      const leftStyle = left ? mapped.get(left.end - 1) : undefined
      const rightStyle = right ? mapped.get(right.start) : undefined
      return leftStyle && rightStyle && sameStyle(leftStyle, rightStyle)
        ? leftStyle
        : {}
    })
  )
}

export const textRuns = (text: string, spans: readonly TextSpan[]) =>
  [0, ...spans.flatMap((span) => [span.start, span.end]), text.length]
    .filter((at, index, all) => at <= text.length && all.indexOf(at) === index)
    .sort((a, b) => a - b)
    .slice(0, -1)
    .map((start, index, starts) => {
      const end = starts[index + 1] ?? text.length
      const span = spans.find(
        (candidate) => candidate.start <= start && start < candidate.end
      )
      return {
        text: text.slice(start, end),
        start,
        style: span ? styleOf(span) : {},
      }
    })

export const sameSpans = (
  a: readonly TextSpan[] | undefined,
  b: readonly TextSpan[] | undefined
) => {
  const left = a ?? []
  const right = b ?? []
  return (
    left.length === right.length &&
    left.every((span, index) => {
      const other = right[index]!
      return (
        span.start === other.start &&
        span.end === other.end &&
        sameStyle(span, other)
      )
    })
  )
}

const wordPairs = (before: readonly string[], after: readonly string[]) => {
  const table = Array.from({ length: before.length + 1 }, () =>
    Array.from({ length: after.length + 1 }, () => 0)
  )
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--)
      table[i]![j] =
        before[i] === after[j]
          ? table[i + 1]![j + 1]! + 1
          : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
  const pairs: (number | undefined)[] = []
  const pending = { old: [] as number[], new: [] as number[] }
  const flush = () => {
    pending.new.forEach((newIndex, offset) => {
      pairs[newIndex] = pending.old[offset]
    })
    pending.old = []
    pending.new = []
  }
  let i = 0
  let j = 0
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      flush()
      pairs[j] = i
      i++
      j++
    } else if (
      j >= after.length ||
      (i < before.length && table[i + 1]![j]! >= table[i]![j + 1]!)
    )
      pending.old.push(i++)
    else pending.new.push(j++)
  }
  flush()
  return pairs
}

const wordKey = (word: string) =>
  word.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

const remapWord = (
  previous: string,
  next: string,
  styles: readonly CharStyle[]
): CharStyle[] => {
  const at = next.indexOf(previous)
  if (at >= 0)
    return Array.from({ length: next.length }, (_, index) =>
      index < at ? {} : (styles[index - at] ?? styles.at(-1)!)
    )
  const shortest = Math.min(previous.length, next.length)
  const prefix = commonLength(
    shortest,
    (index) => previous[index] === next[index]
  )
  const suffix = commonLength(
    shortest - prefix,
    (index) => previous.at(-1 - index) === next.at(-1 - index)
  )
  const inserted =
    previous.length - suffix > prefix
      ? styles[prefix]
      : (styles[prefix - 1] ?? styles[prefix])
  const delta = next.length - previous.length
  return Array.from({ length: next.length }, (_, index) => {
    if (index < prefix) return styles[index]!
    if (index >= next.length - suffix) return styles[index - delta]!
    return inserted ?? {}
  })
}

const commonLength = (limit: number, same: (index: number) => boolean) => {
  const mismatch = Array.from({ length: limit }, (_, index) => index).find(
    (index) => !same(index)
  )
  return mismatch ?? limit
}

const charStyles = (length: number, spans: readonly TextSpan[]) =>
  Array.from({ length }, (_, index): CharStyle => {
    const span = spans.find(
      (candidate) => candidate.start <= index && index < candidate.end
    )
    return span ? styleOf(span) : {}
  })

const styleOf = (span: {
  font?: string | undefined
  color?: string | undefined
  sizeScale?: number | undefined
}): CharStyle => ({
  ...(span.font === undefined ? {} : { font: span.font }),
  ...(span.color === undefined ? {} : { color: span.color }),
  ...(span.sizeScale === undefined ? {} : { sizeScale: span.sizeScale }),
})

const patched = (current: CharStyle, style: SpanStyle): CharStyle => {
  const sizeScale =
    style.sizeScale === undefined
      ? current.sizeScale
      : style.sizeScale === null || !Number.isFinite(style.sizeScale)
        ? undefined
        : clamp(style.sizeScale, MIN_SPAN_SCALE, MAX_SPAN_SCALE)
  return styleOf({
    font:
      style.font === undefined ? current.font : style.font?.trim() || undefined,
    color: patchedColor(current.color, style.color),
    sizeScale: sizeScale === 1 ? undefined : sizeScale,
  })
}

const patchedColor = (
  current: string | undefined,
  next: string | null | undefined
) => {
  if (next === undefined) return current
  if (next === null) return undefined
  return /^#[0-9a-f]{6}$/i.test(next) ? next : current
}

const sameStyle = (a: CharStyle, b: CharStyle) =>
  a.font === b.font && a.color === b.color && a.sizeScale === b.sizeScale

const runs = (styles: readonly CharStyle[]): TextSpan[] =>
  styles.reduce<TextSpan[]>((spans, style, index) => {
    if (Object.keys(style).length === 0) return spans
    const last = spans.at(-1)
    if (last && last.end === index && sameStyle(last, style)) {
      spans[spans.length - 1] = { ...last, end: index + 1 }
      return spans
    }
    spans.push({ start: index, end: index + 1, ...style })
    return spans
  }, [])
