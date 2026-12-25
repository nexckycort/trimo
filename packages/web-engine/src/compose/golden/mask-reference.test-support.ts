import { type Mask, maskPlacement } from '@trimo/core'

export const maskReference = (mask: Mask, width: number, height: number) => {
  const placed = maskPlacement(mask)
  const side = Math.min(width, height)
  const radians = (placed.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const span = Math.abs(sin) * width + Math.abs(cos) * height
  return (x: number, y: number) => {
    const dx = x - placed.x * width
    const dy = y - placed.y * height
    const across = cos * dx + sin * dy
    const down = cos * dy - sin * dx
    const kept = keptBy(mask, { across, down, side, span, width, height })
    return mask.invert ? 1 - kept : kept
  }
}

type Point = {
  across: number
  down: number
  side: number
  span: number
  width: number
  height: number
}

const keptBy = (mask: Mask, point: Point) => {
  const placed = maskPlacement(mask)
  const reach = mask.feather * 0.25
  if (mask.shape === 'linear')
    return ramp(point.down, reach * point.span, reach * point.span)
  if (mask.shape === 'mirror') {
    const half = 0.25 * placed.height * point.side
    return ramp(
      Math.abs(point.down) - half,
      Math.min(reach * point.span, half),
      reach * point.span
    )
  }
  if (mask.shape === 'rect') {
    const thinnest = Math.min(placed.width, placed.height)
    const dx = Math.abs(point.across) - 0.4 * point.width * placed.width
    const dy = Math.abs(point.down) - 0.4 * point.height * placed.height
    const edge = reach * point.side * thinnest
    return ramp(
      Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
        Math.min(Math.max(dx, dy), 0),
      edge,
      edge
    )
  }
  return ramp(
    Math.hypot(point.across / placed.width, point.down / placed.height) /
      point.side -
      0.5,
    reach,
    reach
  )
}

const ramp = (distance: number, inner: number, outer: number) => {
  const t = Math.min(1, Math.max(0, (distance + inner) / (inner + outer)))
  return 1 - t * t * (3 - 2 * t)
}
