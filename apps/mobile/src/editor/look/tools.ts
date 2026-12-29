import { Platform } from 'react-native'
import { strings } from '@/i18n/strings'
import { clipHasSize } from '../framing/clip-has-size'
import type { Tool } from '../tools/types'
import { ClipAdjustPanel, OverlayAdjustPanel } from './adjust-panel'
import { BlendPanel } from './blend-panel'
import { ChromaPanel } from './chroma-panel'
import { ClipMaskPanel, OverlayMaskPanel } from './mask-panel'
import { CLIP_MASK_TOOL_ID, OVERLAY_MASK_TOOL_ID } from './mask-store'

const ADJUST = {
  ios: 'slider.horizontal.3',
  android: 'tune',
  web: 'tune',
} as const

const MASK = { ios: 'theatermasks', android: 'masks', web: 'masks' } as const

const MASK_SNAP_POINTS = [240, 440]

const engineBlendsOverlays = Platform.OS === 'ios'

const blendTools: Tool[] = engineBlendsOverlays
  ? [
      {
        id: 'overlay.blend',
        label: strings.look.blend,
        symbol: {
          ios: 'drop.halffull',
          android: 'gradient',
          web: 'gradient',
        },
        scope: 'overlay',
        order: 440,
        get panel() {
          return BlendPanel
        },
      },
    ]
  : []

export const lookTools: Tool[] = [
  {
    id: 'clip.adjust',
    label: strings.look.adjust,
    symbol: ADJUST,
    scope: 'clip',
    order: 410,
    get panel() {
      return ClipAdjustPanel
    },
  },
  {
    id: 'overlay.adjust',
    label: strings.look.adjust,
    symbol: ADJUST,
    scope: 'overlay',
    order: 410,
    get panel() {
      return OverlayAdjustPanel
    },
  },
  {
    id: 'overlay.chroma',
    label: strings.look.chroma,
    symbol: {
      ios: 'person.and.background.dotted',
      android: 'background_replace',
      web: 'background_replace',
    },
    scope: 'overlay',
    order: 420,
    get panel() {
      return ChromaPanel
    },
    snapPoints: [250, 300],
  },
  {
    id: CLIP_MASK_TOOL_ID,
    label: strings.look.mask,
    symbol: MASK,
    scope: 'clip',
    order: 420,
    isEnabled: clipHasSize,
    get panel() {
      return ClipMaskPanel
    },
    snapPoints: MASK_SNAP_POINTS,
  },
  {
    id: OVERLAY_MASK_TOOL_ID,
    label: strings.look.mask,
    symbol: MASK,
    scope: 'overlay',
    order: 430,
    get panel() {
      return OverlayMaskPanel
    },
    snapPoints: MASK_SNAP_POINTS,
  },
  ...blendTools,
]
