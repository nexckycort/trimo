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
    playing: () => boolean
    seek: (timeUs: number) => void
    play: () => void
  },
  render: () => Promise<number | null>,
  capture: (frameUs: number | null) => Promise<T>
) => {
  const before = { timeUs: playback.playheadUs(), playing: playback.playing() }
  const rendering = render()
  const borrowedUs = playback.playheadUs()
  return capture(await rendering).finally(() => {
    if (playback.playheadUs() !== borrowedUs) return
    playback.seek(before.timeUs)
    if (before.playing) playback.play()
  })
}
