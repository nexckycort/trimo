import FramePersonIcon from '~icons/material-symbols/frame-person'
import { strings } from '@/i18n/strings'
import { selectedOverlayOf } from '../tools/selected'
import type { Tool } from '../tools/types'
import { CutoutPanel } from './cutout-panel'

export const cutoutTools: Tool[] = [
  {
    id: 'overlay.cutout',
    label: strings.cutout.title,
    icon: FramePersonIcon,
    scope: 'overlay',
    order: 415,
    shortcut: ['x'],
    isEnabled: (state) => {
      const overlay = selectedOverlayOf(state)
      const kind = overlay && state.project.assets[overlay.assetId]?.kind
      return kind === 'video' || kind === 'image'
    },
    panel: CutoutPanel,
  },
]
