export type ExportRange = { startUs: number; endUs: number }

export function resolveRange(
  durationUs: number,
  range?: ExportRange
): ExportRange {
  const result = range ?? { startUs: 0, endUs: durationUs }
  if (
    !Number.isSafeInteger(result.startUs) ||
    !Number.isSafeInteger(result.endUs) ||
    result.startUs < 0 ||
    result.endUs > durationUs ||
    result.endUs <= result.startUs
  )
    throw new RangeError(
      'Invalid export range: expected 0 <= start < end <= duration'
    )
  return result
}
