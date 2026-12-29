import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { SocialPreviewPanel } from './social-preview-panel'

export const socialTools: Tool[] = [
  {
    id: 'social',
    label: strings.socialPreview.title,
    symbol: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
    scope: 'root',
    order: 650,
    isEnabled: (state) => state.project.clips.length > 0,
    get panel() {
      return SocialPreviewPanel
    },
  },
]
