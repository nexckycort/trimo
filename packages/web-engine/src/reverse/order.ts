export function* reversedFrames<T extends { timeUs: number }>(
  frames: readonly T[],
  inUs: number,
  endUs: number,
  outUs: number
) {
  let rightUs = endUs
  for (let index = frames.length - 1; index >= 0; index--) {
    const frame = frames[index]!
    const leftUs = Math.max(inUs, frame.timeUs)
    if (rightUs > leftUs) {
      yield {
        frame,
        timestampUs: outUs - rightUs,
        durationUs: rightUs - leftUs,
      }
      rightUs = leftUs
    }
  }
}

export const keptFromUs = (
  timestampsUs: readonly number[],
  startUs: number,
  endUs: number,
  maxFrames: number
) => {
  const window = timestampsUs
    .filter((timeUs) => timeUs >= startUs && timeUs < endUs)
    .sort((a, b) => a - b)
  return window.length > maxFrames
    ? window[window.length - maxFrames]!
    : -Infinity
}
