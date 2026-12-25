import BackgroundReplaceIcon from '~icons/material-symbols/background-replace'
import GradientIcon from '~icons/material-symbols/gradient'
import MasksIcon from '~icons/material-symbols/masks'
import PaletteIcon from '~icons/material-symbols/palette'
import TuneIcon from '~icons/material-symbols/tune'
import { strings } from '@/i18n/strings'
import { hasVisualSize } from '../tools/selected'
import type { Tool } from '../tools/types'
import { ClipAdjustPanel, OverlayAdjustPanel } from './adjust-panel'
import { BlendPanel } from './blend-panel'
import { ChromaPanel } from './chroma-panel'
import { ClipHslPanel } from './hsl-panel'
import { ClipMaskPanel, OverlayMaskPanel } from './mask-panel'
import { CLIP_MASK_TOOL_ID, OVERLAY_MASK_TOOL_ID } from './mask-store'

export const lookTools: Tool[] = [
  {
    id: 'clip.adjust',
    label: strings.look.adjust,
    icon: TuneIcon,
    scope: 'clip',
    order: 410,
    shortcut: ['A'],
    panel: ClipAdjustPanel,
  },
  {
    id: 'clip.hsl',
    label: strings.hsl.title,
    icon: PaletteIcon,
    scope: 'clip',
    order: 415,
    panel: ClipHslPanel,
  },
  {
    id: CLIP_MASK_TOOL_ID,
    label: strings.look.mask,
    icon: MasksIcon,
    scope: 'clip',
    order: 420,
    shortcut: ['M'],
    isEnabled: hasVisualSize,
    panel: ClipMaskPanel,
  },
  {
    id: 'overlay.adjust',
    label: strings.look.adjust,
    icon: TuneIcon,
    scope: 'overlay',
    order: 410,
    shortcut: ['A'],
    panel: OverlayAdjustPanel,
  },
  {
    id: 'overlay.chroma',
    label: strings.look.chroma,
    icon: BackgroundReplaceIcon,
    scope: 'overlay',
    order: 420,
    shortcut: ['C'],
    panel: ChromaPanel,
  },
  {
    id: OVERLAY_MASK_TOOL_ID,
    label: strings.look.mask,
    icon: MasksIcon,
    scope: 'overlay',
    order: 430,
    shortcut: ['M'],
    panel: OverlayMaskPanel,
  },
  {
    id: 'overlay.blend',
    label: strings.look.blend,
    icon: GradientIcon,
    scope: 'overlay',
    order: 440,
    shortcut: ['B'],
    panel: BlendPanel,
  },
]
