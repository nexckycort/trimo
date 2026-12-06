import {
  isCaption,
  isLinkedCaption,
  MIN_TEXT_US,
  projectDurationUs,
  setCaptionLinked,
} from '@trimo/core'
import { toast } from 'sonner'
import ClosedCaptionIcon from '~icons/material-symbols/closed-caption-outline'
import LinkIcon from '~icons/material-symbols/link'
import LinkOffIcon from '~icons/material-symbols/link-off'
import SubjectIcon from '~icons/material-symbols/subject'
import { strings } from '@/i18n/strings'
import { selectedTextOf } from '../text/selected-text'
import type { Tool, ToolPressContext, ToolState } from '../tools/types'
import { CAPTION_LINES_TOOL, CaptionLinesPanel } from './caption-lines-panel'
import { CaptionsPanel } from './captions-panel'

const linkedIs = (linked: boolean) => (state: ToolState) => {
  const text = selectedTextOf(state)
  return (
    text !== undefined && isCaption(text) && isLinkedCaption(text) === linked
  )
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
    icon: LinkIcon,
    scope: 'text',
    order: 40,
    shortcut: ['l'],
    isVisible: linkedIs(true),
    onPress: link(false),
  },
  {
    id: 'text.unlinked',
    label: strings.captions.unlinked,
    icon: LinkOffIcon,
    scope: 'text',
    order: 40,
    shortcut: ['l'],
    isVisible: linkedIs(false),
    onPress: link(true),
  },
  {
    id: 'text.captions',
    label: strings.captions.title,
    icon: ClosedCaptionIcon,
    scope: 'menu:text',
    order: 200,
    shortcut: ['c'],
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    panel: CaptionsPanel,
  },
  {
    id: CAPTION_LINES_TOOL,
    label: strings.captions.lines,
    icon: SubjectIcon,
    scope: 'menu:text',
    order: 210,
    shortcut: ['l'],
    isEnabled: (state) => state.project.texts.some(isCaption),
    panel: CaptionLinesPanel,
  },
]
