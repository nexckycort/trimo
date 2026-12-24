import AspectRatioIcon from '~icons/material-symbols/aspect-ratio'
import FormatColorFillIcon from '~icons/material-symbols/format-color-fill'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BackgroundPicker, CanvasPanel } from './canvas-panel'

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
  {
    id: 'background',
    label: strings.canvas.background,
    icon: FormatColorFillIcon,
    scope: 'root',
    order: 520,
    isEnabled: (state) => state.project.clips.length > 0,
    panel: BackgroundPicker,
  },
]
