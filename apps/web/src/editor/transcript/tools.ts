import TranscriptIcon from '~icons/material-symbols/subject'
import { strings } from '@/i18n/strings'
import { isVideoSelected } from '../tools/selected'
import type { Tool } from '../tools/types'
import { TranscriptPanel } from './transcript-panel'

export const transcriptTools: Tool[] = [
  {
    id: 'clip.transcript',
    label: strings.webTranscript.title,
    icon: TranscriptIcon,
    scope: 'clip',
    order: 245,
    isEnabled: isVideoSelected,
    panel: TranscriptPanel,
  },
]
