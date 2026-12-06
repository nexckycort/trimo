import AspectRatioIcon from '~icons/material-symbols/aspect-ratio'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { CanvasPanel } from './canvas-panel'

export const canvasTools: Tool[] = [
  {
    id: 'canvas',
    label: strings.canvas.title,
    icon: AspectRatioIcon,
    scope: 'root',
    order: 600,
    isEnabled: (state) => state.project.clips.length > 0,
    panel: CanvasPanel,
  },
]
