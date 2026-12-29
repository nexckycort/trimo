import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { CutoutHost } from './cutout-host'
import { CutoutPanel } from './cutout-panel'

export const cutoutTools: Tool[] = [
  {
    id: 'overlay.cutout',
    label: strings.cutout.title,
    symbol: {
      ios: 'person.crop.rectangle',
      android: 'frame_person',
      web: 'frame_person',
    },
    scope: 'overlay',
    order: 415,
    isEnabled: (state) => {
      const overlay = state.project.overlays.find(
        (item) => item.id === state.selection?.id
      )
      const kind = overlay && state.project.assets[overlay.assetId]?.kind
      return kind === 'video' || kind === 'image'
    },
    get panel() {
      return CutoutPanel
    },
    host: CutoutHost,
  },
]
