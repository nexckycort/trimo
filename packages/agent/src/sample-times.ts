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
