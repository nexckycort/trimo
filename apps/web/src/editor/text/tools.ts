import {
  addText,
  addMotionTitles,
  deleteText,
  duplicateText,
  MIN_TEXT_US,
  projectDurationUs,
} from '@trimo/core'
import AnimationIcon from '~icons/material-symbols/animation'
import ContentCopyIcon from '~icons/material-symbols/content-copy'
import DashboardIcon from '~icons/material-symbols/dashboard-outline'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import EditIcon from '~icons/material-symbols/edit-outline'
import FontDownloadIcon from '~icons/material-symbols/font-download-outline'
import PaletteIcon from '~icons/material-symbols/palette-outline'
import TextFieldsIcon from '~icons/material-symbols/text-fields'
import TitleIcon from '~icons/material-symbols/title'
import { strings } from '@/i18n/strings'
import { editorStore } from '../editor-store'
import { writePlayheadUs } from '../timeline/playhead'
import type { Tool } from '../tools/types'
import { transport } from '../transport'
import { TextAnimationPanel } from './animation-panel'
import { TextEditPanel } from './edit-panel'
import { FontPanel } from './font-panel'
import { TextStylePanel } from './style-panel'
import { TextTemplatesPanel } from './templates-panel'

export const TEXT_EDIT_TOOL = 'text.edit'

export const textTools: Tool[] = [
  {
    id: 'text',
    label: strings.text.add,
    icon: TitleIcon,
    scope: 'root',
    order: 300,
    shortcut: ['t'],
    menu: 'menu:text',
  },
  {
    id: 'text.add',
    label: strings.text.addText,
    icon: TextFieldsIcon,
    scope: 'menu:text',
    order: 100,
    shortcut: ['t'],
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    onPress: (context) => {
      const textId = crypto.randomUUID()
      context.edit((current) =>
        addText(current, textId, context.playheadUs, strings.text.placeholder)
      )
      const added = editorStore.state.history.present.texts.find(
        (text) => text.id === textId
      )
      if (!added) return
      if (context.playheadUs >= added.endUs)
        writePlayheadUs(transport.playhead, added.startUs)
      context.select({ scope: 'text', id: textId })
      context.openPanel(TEXT_EDIT_TOOL)
    },
  },
  ...(['title', 'lowerThird', 'credits', 'telemetry'] as const).map(
    (preset, index): Tool => ({
      id: `text.motion.${preset}`,
      label: strings.motion[preset],
      scope: 'menu:text',
      order: 200 + index,
      icon: AnimationIcon,
      isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
      onPress: (context) => {
        const id = crypto.randomUUID()
        const nextIds = [id, crypto.randomUUID()]
        context.edit((current) => {
          const queue = [...nextIds]
          return addMotionTitles(
            current,
            {
              preset,
              title:
                preset === 'telemetry'
                  ? strings.motion.speed
                  : strings.motion.placeholder,
              subtitle:
                preset === 'telemetry'
                  ? strings.motion.stats
                  : strings.motion.subtitle,
              startUs: context.playheadUs,
              durationUs: 3_000_000,
            },
            () => queue.shift() ?? crypto.randomUUID()
          )
        })
        const added = editorStore.state.history.present.texts.find(
          (text) => text.id === id
        )
        if (!added) return
        if (context.playheadUs >= added.endUs)
          writePlayheadUs(transport.playhead, added.startUs)
        context.select({ scope: 'text', id })
      },
    })
  ),
  {
    id: 'text.templates',
    label: strings.textTemplates.title,
    icon: DashboardIcon,
    scope: 'text',
    order: 50,
    shortcut: ['shift+t'],
    panel: TextTemplatesPanel,
  },
  {
    id: TEXT_EDIT_TOOL,
    label: strings.editor.edit,
    icon: EditIcon,
    scope: 'text',
    order: 100,
    shortcut: ['enter', 'e'],
    panel: TextEditPanel,
  },
  {
    id: 'text.duplicate',
    label: strings.timing.duplicate,
    icon: ContentCopyIcon,
    scope: 'text',
    order: 110,
    shortcut: ['d'],
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      const copyId = crypto.randomUUID()
      context.edit((current) => duplicateText(current, id, copyId))
      const copy = editorStore.state.history.present.texts.find(
        (text) => text.id === copyId
      )
      if (!copy) return
      writePlayheadUs(transport.playhead, copy.startUs)
      context.select({ scope: 'text', id: copyId })
    },
  },
  {
    id: 'text.font',
    label: strings.textStyle.font,
    icon: FontDownloadIcon,
    scope: 'text',
    order: 150,
    shortcut: ['f'],
    panel: FontPanel,
  },
  {
    id: 'text.style',
    label: strings.text.style,
    icon: PaletteIcon,
    scope: 'text',
    order: 200,
    shortcut: ['c'],
    panel: TextStylePanel,
  },
  {
    id: 'text.animation',
    label: strings.textStyle.animation,
    icon: AnimationIcon,
    scope: 'text',
    order: 250,
    shortcut: ['a'],
    panel: TextAnimationPanel,
  },
  {
    id: 'text.delete',
    label: strings.common.delete,
    icon: DeleteIcon,
    scope: 'text',
    order: 1000,
    shortcut: ['delete', 'backspace'],
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteText(current, id))
      context.select(null)
    },
  },
]
