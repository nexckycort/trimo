import { strings } from '@/i18n/strings'
import type { Tool, ToolState } from '../tools/types'
import { CurvePanel } from './curve-panel'

const hasKeyframes = (state: ToolState) => {
  const selection = state.selection
  if (!selection) return false
  const items =
    selection.scope === 'clip'
      ? state.project.clips
      : selection.scope === 'overlay'
        ? state.project.overlays
        : state.project.texts
  return (
    (items.find((item) => item.id === selection.id)?.keyframes.length ?? 0) > 1
  )
}

const SYMBOL = {
  ios: 'point.topleft.down.to.point.bottomright.curvepath',
  android: 'conversion_path',
  web: 'conversion_path',
} as const

export const keyframeTools: Tool[] = [
  {
    id: 'clip.curve',
    label: strings.keyframes.curve,
    symbol: SYMBOL,
    scope: 'clip',
    order: 520,
    isEnabled: hasKeyframes,
    get panel() {
      return CurvePanel
    },
  },
  {
    id: 'overlay.curve',
    label: strings.keyframes.curve,
    symbol: SYMBOL,
    scope: 'overlay',
    order: 450,
    isEnabled: hasKeyframes,
    get panel() {
      return CurvePanel
    },
  },
  {
    id: 'text.curve',
    label: strings.keyframes.curve,
    symbol: SYMBOL,
    scope: 'text',
    order: 260,
    isEnabled: hasKeyframes,
    get panel() {
      return CurvePanel
    },
  },
]
