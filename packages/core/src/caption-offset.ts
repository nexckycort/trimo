export const shiftPreview = (
  range: { minUs: number; maxUs: number },
  milliseconds: string
) => {
  const text = milliseconds.trim().replace(',', '.')
  const offsetUs = text === '' ? NaN : Math.round(Number(text) * 1000)
  if (!Number.isFinite(offsetUs)) return { offsetUs: null, appliedUs: 0 }
  return {
    offsetUs,
    appliedUs: Math.min(Math.max(offsetUs, range.minUs), range.maxUs),
  }
}

export const formatOffsetMs = (us: number) => {
  const milliseconds = Math.round(us) / 1000
  return milliseconds > 0 ? `+${milliseconds}` : String(milliseconds)
}
