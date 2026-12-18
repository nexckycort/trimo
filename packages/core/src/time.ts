export const US_PER_SECOND = 1_000_000

export const secondsToUs = (seconds: number) =>
  Math.round(seconds * US_PER_SECOND)

export const usToSeconds = (us: number) => us / US_PER_SECOND

export const formatTimecode = (us: number) => {
  const totalSeconds = Math.floor(Math.max(0, us) / US_PER_SECOND)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${pad(minutes)}:${pad(seconds)}`
}

export const formatCueTime = (us: number): string =>
  `${formatTimecode(us)}.${String(us % US_PER_SECOND)
    .padStart(6, '0')
    .slice(0, us % 1000 ? 6 : 3)}`

const pad = (value: number) => value.toString().padStart(2, '0')
