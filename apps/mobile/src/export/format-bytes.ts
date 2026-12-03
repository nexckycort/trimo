const UNITS = ['KB', 'MB', 'GB']

export const formatBytes = (bytes: number) => {
  const exponent = Math.min(
    UNITS.length,
    Math.max(1, Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1000)))
  )
  const value = bytes / 1000 ** exponent
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${UNITS[exponent - 1]}`
}
