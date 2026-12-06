import PhoneIcon from '~icons/material-symbols/smartphone'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { SocialPreviewPanel } from './social-preview-panel'

export const socialTools: Tool[] = [
  {
    id: 'social',
    label: strings.socialPreview.title,
    icon: PhoneIcon,
    scope: 'root',
    order: 650,
    isEnabled: (state) => state.project.clips.length > 0,
    panel: SocialPreviewPanel,
  },
]
