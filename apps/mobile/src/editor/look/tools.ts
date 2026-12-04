import { Platform } from 'react-native'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { ClipAdjustPanel, OverlayAdjustPanel } from './adjust-panel'
import { ADJUST_SNAP_POINTS } from './adjust-snap'
import { BlendPanel } from './blend-panel'
import { ChromaPanel } from './chroma-panel'
import { MaskPanel } from './mask-panel'

const ADJUST = {
  ios: 'slider.horizontal.3',
  android: 'tune',
  web: 'tune',
} as const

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
        panel: BlendPanel,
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
    panel: ClipAdjustPanel,
    snapPoints: ADJUST_SNAP_POINTS,
  },
  {
    id: 'overlay.adjust',
    label: strings.look.adjust,
    symbol: ADJUST,
    scope: 'overlay',
    order: 410,
    panel: OverlayAdjustPanel,
    snapPoints: ADJUST_SNAP_POINTS,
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
    panel: ChromaPanel,
    snapPoints: [250, 300],
  },
  {
    id: 'overlay.mask',
    label: strings.look.mask,
    symbol: { ios: 'theatermasks', android: 'masks', web: 'masks' },
    scope: 'overlay',
    order: 430,
    panel: MaskPanel,
  },
  ...blendTools,
]
