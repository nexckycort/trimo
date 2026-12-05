import { isCaption, isLinkedCaption, setCaptionLinked } from '@trimo/core'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import type { Tool, ToolPressContext, ToolState } from '../tools/types'
import { CAPTION_LINES_TOOL, CaptionLinesPanel } from './caption-lines-panel'
import { CaptionsHost } from './captions-host'
import { CaptionsPanel } from './captions-panel'

const selectedCaption = (state: ToolState) =>
  state.selection?.scope === 'text'
    ? state.project.texts.find(
        (text) => text.id === state.selection?.id && isCaption(text)
      )
    : undefined

const linkedIs = (linked: boolean) => (state: ToolState) => {
  const caption = selectedCaption(state)
  return caption !== undefined && isLinkedCaption(caption) === linked
}

const link = (linked: boolean) => (context: ToolPressContext) => {
  const id = context.selection?.id
  if (!id) return
  context.edit((project) => setCaptionLinked(project, id, linked))
  toast(linked ? strings.captions.linked : strings.captions.unlinked)
}

export const captionTools: Tool[] = [
  {
    id: 'text.linked',
    label: strings.captions.linked,
    symbol: { ios: 'link', android: 'link', web: 'link' },
    scope: 'text',
    order: 40,
    isVisible: linkedIs(true),
    onPress: link(false),
  },
  {
    id: 'text.unlinked',
    label: strings.captions.unlinked,
    symbol: {
      ios: 'personalhotspot.slash',
      android: 'link_off',
      web: 'link_off',
    },
    scope: 'text',
    order: 40,
    isVisible: linkedIs(false),
    onPress: link(true),
  },
  {
    id: 'text.captions',
    label: strings.captions.title,
    symbol: {
      ios: 'captions.bubble',
      android: 'closed_caption',
      web: 'closed_caption',
    },
    scope: 'menu:text',
    order: 200,
    isEnabled: (state) =>
      state.project.clips.some(
        (clip) =>
          clip.volume > 0 &&
          state.project.assets[clip.assetId]?.kind === 'video'
      ),
    panel: CaptionsPanel,
    host: CaptionsHost,
  },
  {
    id: CAPTION_LINES_TOOL,
    label: strings.captions.lines,
    symbol: { ios: 'text.alignleft', android: 'subject', web: 'subject' },
    scope: 'menu:text',
    order: 210,
    isEnabled: (state) => state.project.texts.some(isCaption),
    panel: CaptionLinesPanel,
    snapPoints: [300, 520],
  },
]
