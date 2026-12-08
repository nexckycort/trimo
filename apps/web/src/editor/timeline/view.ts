export type View = { startUs: number; pxPerSecond: number; width: number }

export const DEFAULT_PX_PER_SECOND = 60
export const MAX_FRAME_PX = 96
const FIT_FRACTION = 0.92
const START_PAD_PX = 12
const ZOOM_PER_WHEEL_PX = 0.01
const MAX_WHEEL_PX = 50

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

export const usToX = (us: number, view: View) =>
  ((us - view.startUs) * view.pxPerSecond) / 1_000_000

export const xToUs = (x: number, view: View) =>
  view.startUs + (x * 1_000_000) / view.pxPerSecond

export const pxToUs = (px: number, pxPerSecond: number) =>
  (px * 1_000_000) / pxPerSecond

export const fitPxPerSecond = (width: number, contentUs: number) =>
  width <= 0 || contentUs <= 0
    ? DEFAULT_PX_PER_SECOND
    : (width * FIT_FRACTION * 1_000_000) / contentUs

export const zoomLimits = (width: number, contentUs: number, fps: number) => ({
  minPxPerSecond: Math.min(
    fitPxPerSecond(width, contentUs),
    DEFAULT_PX_PER_SECOND
  ),
  maxPxPerSecond: MAX_FRAME_PX * fps,
})

export const scrollRange = (
  view: Pick<View, 'pxPerSecond' | 'width'>,
  contentUs: number
) => {
  const minUs = -pxToUs(START_PAD_PX, view.pxPerSecond)
  return {
    minUs,
    maxUs: Math.max(
      minUs,
      contentUs - pxToUs(view.width / 2, view.pxPerSecond)
    ),
  }
}

export const clampStartUs = (
  startUs: number,
  view: Pick<View, 'pxPerSecond' | 'width'>,
  contentUs: number
) => {
  const range = scrollRange(view, contentUs)
  return clamp(startUs, range.minUs, range.maxUs)
}

export type ScrollThumb = { start: number; size: number }

export const scrollThumb = (view: View, contentUs: number): ScrollThumb => {
  const range = scrollRange(view, contentUs)
  const visibleUs = pxToUs(view.width, view.pxPerSecond)
  const totalUs = range.maxUs - range.minUs + visibleUs
  if (view.width <= 0 || totalUs <= 0) return { start: 0, size: 1 }
  return {
    start: (view.startUs - range.minUs) / totalUs,
    size: visibleUs / totalUs,
  }
}

export const thumbStartUs = (start: number, view: View, contentUs: number) => {
  const range = scrollRange(view, contentUs)
  const totalUs =
    range.maxUs - range.minUs + pxToUs(view.width, view.pxPerSecond)
  return clampStartUs(range.minUs + start * totalUs, view, contentUs)
}

export const wheelScrollPx = (
  wheel: { dx: number; dy: number; zoom: boolean; horizontal: boolean },
  canScrollY: boolean
) => {
  if (wheel.zoom) return { x: 0, y: 0 }
  if (wheel.horizontal) return { x: wheel.dy || wheel.dx, y: 0 }
  if (canScrollY) return { x: wheel.dx, y: wheel.dy }
  return { x: wheel.dx || wheel.dy, y: 0 }
}

export const zoomAt = (
  view: View,
  pxPerSecond: number,
  anchorX: number,
  limits: ReturnType<typeof zoomLimits>,
  contentUs: number
): View => {
  const next = clamp(pxPerSecond, limits.minPxPerSecond, limits.maxPxPerSecond)
  const anchorUs = xToUs(anchorX, view)
  return {
    width: view.width,
    pxPerSecond: next,
    startUs: clampStartUs(
      anchorUs - pxToUs(anchorX, next),
      { pxPerSecond: next, width: view.width },
      contentUs
    ),
  }
}

export const wheelZoomFactor = (deltaY: number) =>
  Math.exp(-clamp(deltaY, -MAX_WHEEL_PX, MAX_WHEEL_PX) * ZOOM_PER_WHEEL_PX)

export const scrollBy = (view: View, deltaPx: number, contentUs: number) =>
  clampStartUs(
    view.startUs + pxToUs(deltaPx, view.pxPerSecond),
    view,
    contentUs
  )

export const fitView = (width: number, contentUs: number, fps: number) => {
  const limits = zoomLimits(width, contentUs, fps)
  const pxPerSecond = clamp(
    fitPxPerSecond(width, contentUs),
    limits.minPxPerSecond,
    limits.maxPxPerSecond
  )
  return {
    width,
    pxPerSecond,
    startUs: -pxToUs(START_PAD_PX, pxPerSecond),
  }
}

export const followPlayhead = (
  view: View,
  playheadUs: number,
  contentUs: number
) => {
  const x = usToX(playheadUs, view)
  if (x >= 0 && x <= view.width) return view.startUs
  return clampStartUs(
    playheadUs - pxToUs(view.width * 0.1, view.pxPerSecond),
    view,
    contentUs
  )
}

const EDGE_ZONE_PX = 48
const EDGE_SCROLL_PX_PER_SECOND = 900
const EDGE_SCROLL_MAX_FRAME_MS = 32

export const edgeScrollPx = (x: number, width: number, elapsedMs: number) => {
  const push =
    x < EDGE_ZONE_PX
      ? Math.max(-1, (x - EDGE_ZONE_PX) / EDGE_ZONE_PX)
      : x > width - EDGE_ZONE_PX
        ? Math.min(1, (x - width + EDGE_ZONE_PX) / EDGE_ZONE_PX)
        : 0
  return (
    (push *
      EDGE_SCROLL_PX_PER_SECOND *
      Math.min(elapsedMs, EDGE_SCROLL_MAX_FRAME_MS)) /
    1000
  )
}
