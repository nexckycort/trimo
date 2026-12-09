export const scaledFrameSize = (
  width: number,
  height: number,
  maxSize: number
) => {
  const scale = Math.min(1, maxSize / Math.max(width, height, 1))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}
