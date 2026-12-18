import { strings } from '@/i18n/strings'
import { isVideoSelected } from '../rough-cut/tools'
import type { Tool } from '../tools/types'
import { TranscriptHost } from './transcript-host'
import { TranscriptPanel } from './transcript-panel'

export const transcriptTools: Tool[] = [
  {
    id: 'clip.transcript',
    label: strings.transcript.title,
    symbol: { ios: 'text.alignleft', android: 'subject', web: 'subject' },
    scope: 'clip',
    order: 245,
    isEnabled: isVideoSelected,
    panel: TranscriptPanel,
    host: TranscriptHost,
    snapPoints: [320, 520],
  },
]
