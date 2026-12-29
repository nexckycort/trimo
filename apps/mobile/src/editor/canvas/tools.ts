import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BackgroundPicker, CanvasPanel } from './canvas-panel'

export const canvasTools: Tool[] = [
  {
    id: 'canvas',
    label: strings.canvas.title,
    symbol: {
      ios: 'aspectratio',
      android: 'aspect_ratio',
      web: 'aspect_ratio',
    },
    scope: 'root',
    order: 600,
    isEnabled: (state) => state.project.clips.length > 0,
    get panel() {
      return CanvasPanel
    },
  },
  {
    id: 'background',
    label: strings.canvas.background,
    symbol: {
      ios: 'paintpalette',
      android: 'format_color_fill',
      web: 'format_color_fill',
    },
    scope: 'root',
    order: 520,
    isEnabled: (state) => state.project.clips.length > 0,
    get panel() {
      return BackgroundPicker
    },
  },
]
