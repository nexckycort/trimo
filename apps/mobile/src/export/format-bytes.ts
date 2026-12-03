const UNITS = ['KB', 'MB', 'GB']

export const createFormatBytes = (locale: string) => {
  const small = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const large = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  return (bytes: number) => {
    const exponent = Math.min(
      UNITS.length,
      Math.max(1, Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1000)))
    )
    const value = bytes / 1000 ** exponent
    return `${(value < 10 ? small : large).format(value)} ${UNITS[exponent - 1]}`
  }
}
