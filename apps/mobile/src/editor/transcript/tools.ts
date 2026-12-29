import { Platform } from 'react-native'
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
    isVisible: () => Platform.OS !== 'android' || Platform.Version >= 34,
    isEnabled: isVideoSelected,
    get panel() {
      return TranscriptPanel
    },
    host: TranscriptHost,
    snapPoints: [320, 520],
  },
]
