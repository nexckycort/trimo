import type { TextRevealBy } from './text-animation.ts'

export type TextRevealCut = { shown: number; next: number; nextOpacity: number }

export const revealWordEnds = (text: string): number[] => {
  const breaks = [...text.matchAll(/\n/g)].map((match) => match.index)
  return [...text.matchAll(/\S+/g)].map(
    (match) =>
      match.index +
      match[0].length -
      breaks.filter((at) => at < match.index).length
  )
}

export const writeRevealCut = (
  out: TextRevealCut,
  fraction: number,
  by: TextRevealBy,
  count: number,
  wordEnds: ArrayLike<number>
): TextRevealCut => {
  out.nextOpacity = 0
  if (fraction >= 1) {
    out.shown = count
    out.next = count
    return out
  }
  if (by === 'letter') {
    out.shown = Math.max(0, Math.floor(fraction * count))
    out.next = out.shown
    return out
  }
  const reached = Math.max(0, fraction) * wordEnds.length
  const words = Math.floor(reached)
  out.shown = words === 0 ? 0 : wordEnds[words - 1]!
  out.next = out.shown
  if (by === 'word' || words >= wordEnds.length) return out
  out.next = wordEnds[words]!
  out.nextOpacity = reached - words
  return out
}
