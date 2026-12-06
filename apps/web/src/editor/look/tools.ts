import BackgroundReplaceIcon from '~icons/material-symbols/background-replace'
import GradientIcon from '~icons/material-symbols/gradient'
import MasksIcon from '~icons/material-symbols/masks'
import TuneIcon from '~icons/material-symbols/tune'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { ClipAdjustPanel, OverlayAdjustPanel } from './adjust-panel'
import { BlendPanel } from './blend-panel'
import { ChromaPanel } from './chroma-panel'
import { MaskPanel } from './mask-panel'

export const lookTools: Tool[] = [
  {
    id: 'clip.adjust',
    label: strings.look.adjust,
    icon: TuneIcon,
    scope: 'clip',
    order: 410,
    shortcut: ['a'],
    panel: ClipAdjustPanel,
  },
  {
    id: 'overlay.adjust',
    label: strings.look.adjust,
    icon: TuneIcon,
    scope: 'overlay',
    order: 410,
    shortcut: ['a'],
    panel: OverlayAdjustPanel,
  },
  {
    id: 'overlay.chroma',
    label: strings.look.chroma,
    icon: BackgroundReplaceIcon,
    scope: 'overlay',
    order: 420,
    shortcut: ['c'],
    panel: ChromaPanel,
  },
  {
    id: 'overlay.mask',
    label: strings.look.mask,
    icon: MasksIcon,
    scope: 'overlay',
    order: 430,
    shortcut: ['m'],
    panel: MaskPanel,
  },
  {
    id: 'overlay.blend',
    label: strings.look.blend,
    icon: GradientIcon,
    scope: 'overlay',
    order: 440,
    shortcut: ['b'],
    panel: BlendPanel,
  },
]
