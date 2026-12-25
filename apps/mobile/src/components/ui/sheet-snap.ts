export const DISMISS = -1

const PROJECTION_S = 0.2
const DISMISS_VELOCITY = 1200

const MIN_STEP = 40

export const restingSnapPoints = (
  snapPoints: readonly number[],
  resting: number
) =>
  (snapPoints[0] ?? 0) <= resting
    ? snapPoints
    : [resting, ...snapPoints.filter((point) => point >= resting + MIN_STEP)]

export const sheetSnapIndex = (
  visible: number,
  velocityY: number,
  snapPoints: readonly number[]
) => {
  'worklet'
  const lowest = snapPoints[0] ?? 0
  if (velocityY > DISMISS_VELOCITY && visible <= lowest) return DISMISS
  const thrown = visible - velocityY * PROJECTION_S
  const projected = visible > lowest ? Math.max(thrown, lowest) : thrown
  if (projected < lowest / 2) return DISMISS
  return snapPoints.reduce(
    (best, point, index) =>
      Math.abs(point - projected) <
      Math.abs((snapPoints[best] ?? 0) - projected)
        ? index
        : best,
    0
  )
}

export const sheetDragOffset = (
  translationY: number,
  visible: number,
  maxVisible: number
) => {
  'worklet'
  const headroom = maxVisible - visible
  if (-translationY <= headroom) return translationY
  return -headroom - Math.sqrt(-translationY - headroom)
}
