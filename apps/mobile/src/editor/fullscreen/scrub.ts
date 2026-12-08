const SWIPE_EXIT_DISTANCE = 96
const SWIPE_EXIT_VELOCITY = 900

export const timeAtX = (x: number, width: number, durationUs: number) => {
  'worklet'
  if (width <= 0) return 0
  return Math.round(Math.min(Math.max(x / width, 0), 1) * durationUs)
}

export const progressOf = (timeUs: number, durationUs: number) => {
  'worklet'
  if (durationUs <= 0) return 0
  return Math.min(Math.max(timeUs / durationUs, 0), 1)
}

export const swipeExits = (translationY: number, velocityY: number) => {
  'worklet'
  return (
    translationY > SWIPE_EXIT_DISTANCE ||
    (translationY > 0 && velocityY > SWIPE_EXIT_VELOCITY)
  )
}
