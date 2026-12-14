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

export const borrowPlayhead = async <T>(
  playback: {
    playheadUs: () => number
    rate: () => number
    transportGeneration: () => number
    seek: (timeUs: number) => void
    setRate: (rate: number) => void
  },
  render: () => Promise<number | null>,
  capture: (frameUs: number | null) => Promise<T>
) => {
  const before = { timeUs: playback.playheadUs(), rate: playback.rate() }
  const rendering = render()
  const borrowed = {
    timeUs: playback.playheadUs(),
    rate: playback.rate(),
    transportGeneration: playback.transportGeneration(),
  }
  try {
    return await capture(await rendering)
  } finally {
    const untouched =
      playback.transportGeneration() === borrowed.transportGeneration
    if (
      playback.playheadUs() === borrowed.timeUs &&
      playback.rate() === borrowed.rate
    ) {
      playback.seek(before.timeUs)
      if (untouched && before.rate !== 0) playback.setRate(before.rate)
    }
  }
}
