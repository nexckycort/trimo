export const sampleTimesUs = (durationUs: number, count: number) =>
  durationUs > 0
    ? Array.from({ length: count }, (_, index) =>
        Math.min(
          durationUs - 1,
          Math.round((durationUs * (index + 0.5)) / count)
        )
      )
    : [0]

export const sheetLayout = (
  count: number,
  width: number,
  height: number,
  maxSize: number
) => {
  const columns = Math.min(
    count,
    Math.max(1, Math.ceil(Math.sqrt((count * height) / width)))
  )
  const rows = Math.ceil(count / columns)
  const label = Math.min(24, Math.floor(maxSize / rows / 4))
  const scale = Math.min(
    1,
    maxSize / (columns * width),
    (maxSize / rows - label) / height
  )
  const tileWidth = Math.max(1, Math.floor(width * scale))
  const tileHeight = Math.max(1, Math.floor(height * scale))
  return {
    columns,
    label,
    tileWidth,
    tileHeight,
    width: columns * tileWidth,
    height: rows * (tileHeight + label),
  }
}
