import { addKeyframe, isLinkedCaption, removeKeyframe } from '@trimo/core'
import { toast } from 'sonner'
import ConversionPathIcon from '~icons/material-symbols/conversion-path'
import DiamondIcon from '~icons/material-symbols/diamond-outline'
import { strings } from '@/i18n/strings'
import type { ActionTool, PanelTool, ToolScope } from '../tools/types'
import { CurvePanel } from './curve-panel'
import { hasKeyframes, keyframeStatus, keyframeSubjectOf } from './subject'

const keyframeTool = (scope: ToolScope, order: number): ActionTool => ({
  id: `${scope}.keyframe`,
  label: strings.keyframes.title,
  icon: DiamondIcon,
  scope,
  order,
  shortcut: ['p'],
  onPress: (context) => {
    const subject = keyframeSubjectOf(context)
    if (!subject) return
    const timeUs = context.playheadUs
    const status = keyframeStatus(subject.item, timeUs)
    if (status === 'unavailable') return
    const linked =
      subject.target.kind === 'text' &&
      context.project.texts.some(
        (text) => text.id === subject.target.id && isLinkedCaption(text)
      )
    context.edit((project) =>
      status === 'remove'
        ? removeKeyframe(project, subject.target, timeUs)
        : addKeyframe(project, subject.target, timeUs)
    )
    if (linked) toast(strings.captions.unlinked)
  },
})

const curveTool = (scope: ToolScope, order: number): PanelTool => ({
  id: `${scope}.curve`,
  label: strings.keyframes.curve,
  icon: ConversionPathIcon,
  scope,
  order,
  shortcut: ['shift+p'],
  isEnabled: hasKeyframes,
  panel: CurvePanel,
})

export const keyframeTools = [
  keyframeTool('clip', 515),
  curveTool('clip', 520),
  keyframeTool('overlay', 445),
  curveTool('overlay', 450),
  keyframeTool('text', 255),
  curveTool('text', 260),
]
