import { insertClips } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import { recordVideo } from '@/recorder/record-video'
import type { Tool } from '../tools/types'

export const recordTools: Tool[] = [
  {
    id: 'record',
    label: strings.recorder.record,
    symbol: { ios: 'video', android: 'videocam', web: 'videocam' },
    scope: 'root',
    order: 850,
    onPress: async (context) => {
      await context.pause()
      const atUs = context.playheadUs.get()
      const asset = await recordVideo()
      if (!asset) return
      context.edit((current) =>
        insertClips(current, [{ clipId: randomUUID(), asset }], atUs)
      )
    },
  },
]
