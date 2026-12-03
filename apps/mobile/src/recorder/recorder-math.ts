import type { CountdownSeconds } from './recorder-settings'

const PROMPTER_DP_PER_SECOND = 40

export const scrollDurationMs = (fromDp: number, toDp: number, speed: number) =>
  (Math.max(0, toDp - fromDp) / (speed * PROMPTER_DP_PER_SECOND)) * 1000

export const nextTimer = (timer: CountdownSeconds): CountdownSeconds => {
  if (timer === 0) return 3
  if (timer === 3) return 10
  return 0
}

export const formatRecordingTime = (seconds: number) => {
  'worklet'
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
  return `${String(minutes).padStart(2, '0')}:${rest}`
}

export const formatSpeed = (speed: number) => {
  'worklet'
  return `${speed.toFixed(1)}×`
}

export const formatFontSize = (size: number) => {
  'worklet'
  return String(Math.round(size))
}
