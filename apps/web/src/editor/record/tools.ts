import { insertClips } from '@trimo/core'
import VideocamIcon from '~icons/material-symbols/videocam'
import { strings } from '@/i18n/strings'
import { editorStore } from '../editor-store'
import type { Tool } from '../tools/types'
import { recordVideo } from './recorder-store'

export const recordTools: Tool[] = [
  {
    id: 'record',
    label: strings.recorder.record,
    icon: VideocamIcon,
    scope: 'root',
    order: 850,
    onPress: async (context) => {
      context.pause()
      const asset = await recordVideo()
      if (!asset || editorStore.state.history.present.id !== context.project.id)
        return
      context.edit((project) =>
        insertClips(
          project,
          [{ clipId: crypto.randomUUID(), asset }],
          context.playheadUs
        )
      )
    },
  },
]
