export const frameOf = (timeUs: number, fps: number) =>
  Math.floor((Math.max(0, timeUs) * fps) / 1_000_000 + 1e-3)

export const formatTimecode = (timeUs: number, fps: number) => {
  const frame = frameOf(timeUs, fps)
  const totalSeconds = Math.floor(frame / fps)
  const hours = Math.floor(totalSeconds / 3600)
  const clock = [
    Math.floor(totalSeconds / 60) % 60,
    totalSeconds % 60,
    frame % fps,
  ].map((part) => part.toString().padStart(2, '0'))
  return hours > 0 ? [hours, ...clock].join(':') : clock.join(':')
}
