export type RecordingClock = {
  startedAt: number
  pausedAt: number | null
  pausedMs: number
}

export const startClock = (now: number): RecordingClock => ({
  startedAt: now,
  pausedAt: null,
  pausedMs: 0,
})

export const pauseClock = (clock: RecordingClock, now: number) =>
  clock.pausedAt === null ? { ...clock, pausedAt: now } : clock

export const resumeClock = (clock: RecordingClock, now: number) =>
  clock.pausedAt === null
    ? clock
    : {
        ...clock,
        pausedAt: null,
        pausedMs: clock.pausedMs + now - clock.pausedAt,
      }

export const recordedMs = (clock: RecordingClock, now: number) =>
  Math.max(0, (clock.pausedAt ?? now) - clock.startedAt - clock.pausedMs)

export const formatRecordedTime = (ms: number) => {
  const total = Math.floor(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const seconds = String(total % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`
}
