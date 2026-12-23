import type {
  SkCanvas,
  SkPaint,
  SkPathBuilder,
} from '@shopify/react-native-skia'
import { BAR_STEP_PX, barHeight, barPeaks, visibleBars } from './bars'

const EDGE_PX = 3
const MIN_HALF_PX = 0.5

export const drawWaveform = (
  canvas: SkCanvas,
  levels: Uint8Array[] | undefined,
  placement: { zeroPx: number; pxPerSecond: number },
  box: {
    left: number
    right: number
    top: number
    height: number
    viewWidth: number
  },
  builder: SkPathBuilder,
  paint: SkPaint
) => {
  'worklet'
  if (!levels) return
  const bars = visibleBars(
    box.left + EDGE_PX,
    box.right - EDGE_PX,
    box.viewWidth,
    placement.zeroPx
  )
  if (bars.end <= bars.first) return
  const picked = barPeaks(levels.length, placement.pxPerSecond)
  const peaks = levels[picked.level]!
  const middle = box.top + box.height / 2
  const reach = box.height / 2 - EDGE_PX
  for (let bar = bars.first; bar < bars.end; bar++) {
    const x = placement.zeroPx + (bar + 0.5) * BAR_STEP_PX
    const half = Math.max(
      MIN_HALF_PX,
      barHeight(peaks, bar, picked.perBar) * reach
    )
    builder.moveTo(x, middle - half)
    builder.lineTo(x, middle + half)
  }
  const path = builder.detach()
  canvas.drawPath(path, paint)
  path.dispose()
}
