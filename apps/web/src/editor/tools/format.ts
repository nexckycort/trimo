export const formatPercent = (value: number) => `${Math.round(value * 100)}%`

export const formatSigned = (value: number) => {
  const percent = Math.round(value * 100)
  return percent > 0 ? `+${percent}` : `${percent}`
}

export const formatDegrees = (degrees: number) => `${Math.round(degrees)}°`

export const formatSeconds = (seconds: number) => `${seconds.toFixed(1)} s`
