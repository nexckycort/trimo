export type TimeRange = { startUs: number; endUs: number }
export const sampleTimes = (range: TimeRange, count: number) => {
  if (
    !Number.isSafeInteger(count) ||
    count < 2 ||
    count > 24 ||
    range.endUs <= range.startUs
  )
    throw new RangeError('Invalid sampling range')
  return [
    ...new Set(
      Array.from(
        { length: count },
        (_, i) =>
          range.startUs +
          Math.round((i * (range.endUs - range.startUs - 1)) / (count - 1))
      )
    ),
  ]
}

export function pixelStats(data: Uint8ClampedArray, threshold = 0.05) {
  let dark = 0,
    sum = 0,
    count = 0
  const histogram = new Map<string, number>()
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    if (luminance <= threshold) dark++
    sum += luminance
    count++
    const color =
      '#' +
      [r, g, b]
        .map((v) =>
          Math.min(255, Math.round(v / 32) * 32)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    histogram.set(color, (histogram.get(color) ?? 0) + 1)
  }
  return {
    darkFraction: count ? dark / count : 0,
    meanLuminance: count ? sum / count : 0,
    palette: [...histogram]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([color, n]) => ({ color, fraction: n / count })),
  }
}

export function createBoundedCache<T>(budget: number) {
  const entries = new Map<string, { value: T; bytes: number }>()
  let used = 0
  return {
    get(key: string) {
      const item = entries.get(key)
      if (!item) return undefined
      entries.delete(key)
      entries.set(key, item)
      return item.value
    },
    set(key: string, value: T, bytes: number) {
      if (bytes > budget) return
      const prior = entries.get(key)
      if (prior) {
        used -= prior.bytes
        entries.delete(key)
      }
      entries.set(key, { value, bytes })
      used += bytes
      while (used > budget) {
        const first = entries.keys().next()
        if (first.done) break
        const entry = entries.get(first.value)
        if (!entry) break
        used -= entry.bytes
        entries.delete(first.value)
      }
    },
    clear() {
      entries.clear()
      used = 0
    },
    get bytes() {
      return used
    },
  }
}
