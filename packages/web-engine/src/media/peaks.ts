export const addPeaks = (
  peaks: Float32Array,
  channel: Float32Array,
  rate: number,
  startSeconds: number,
  peaksPerSecond: number
) => {
  const framesPerPeak = rate / peaksPerSecond
  const offset = startSeconds * rate
  channel.forEach((value, frame) => {
    const index = Math.floor((offset + frame) / framesPerPeak)
    const level = Math.abs(value)
    if (index >= 0 && index < peaks.length && level > peaks[index]!)
      peaks[index] = level
  })
}
