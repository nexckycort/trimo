import {
  addText,
  addMotionTitles,
  canSplitText,
  deleteText,
  duplicateText,
  isCaption,
  isDecoration,
  isInTextBlock,
  MIN_TEXT_US,
  projectDurationUs,
  splitText,
  ungroupText,
} from '@trimo/core'
import AnimationIcon from '~icons/material-symbols/animation'
import ContentCopyIcon from '~icons/material-symbols/content-copy'
import ContentCutIcon from '~icons/material-symbols/content-cut'
import DashboardIcon from '~icons/material-symbols/dashboard-outline'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import EditIcon from '~icons/material-symbols/edit-outline'
import FontDownloadIcon from '~icons/material-symbols/font-download-outline'
import PaletteIcon from '~icons/material-symbols/palette-outline'
import StyleIcon from '~icons/material-symbols/style-outline'
import TextFieldsIcon from '~icons/material-symbols/text-fields'
import TitleIcon from '~icons/material-symbols/title'
import UngroupIcon from '~icons/material-symbols/ungroup'
import { strings } from '@/i18n/strings'
import { editorStore } from '../editor-store'
import { writePlayheadUs } from '../timeline/playhead'
import type { Tool, ToolState } from '../tools/types'
import { transport } from '../transport'
import { TextAnimationPanel } from './animation-panel'
import { applyDesign, FIRST_DESIGN } from './designs'
import { TextEditPanel } from './edit-panel'
import { FontPanel } from './font-panel'
import { selectedTextOf } from './selected-text'
import { TextStylePanel } from './style-panel'
import { TextTemplatesPanel } from './templates-panel'

export const TEXT_EDIT_TOOL = 'text.edit'
const TEXT_TEMPLATES_TOOL = 'text.templates'

const hasWords = (state: ToolState) => {
  const text = selectedTextOf(state)
  return text !== undefined && !isDecoration(text)
}

export const textTools: Tool[] = [
  {
    id: 'text',
    label: strings.text.add,
    icon: TitleIcon,
    scope: 'root',
    order: 300,
    shortcut: ['T'],
    menu: 'menu:text',
  },
  {
    id: 'text.add',
    label: strings.text.addText,
    icon: TextFieldsIcon,
    scope: 'menu:text',
    order: 100,
    shortcut: ['T'],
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
  {
    id: 'text.design',
    label: strings.textDesigns.title,
    icon: StyleIcon,
    scope: 'menu:text',
    order: 150,
    shortcut: ['Shift+T'],
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    onPress: (context) => {
      const textId = crypto.randomUUID()
      context.edit((current) =>
        applyDesign(
          addText(
            current,
            textId,
            context.playheadUs,
            strings.text.placeholder
          ),
          textId,
          FIRST_DESIGN,
          context.playheadUs
        )
      )
      const added = editorStore.state.history.present.texts.find(
        (text) => text.id === textId
      )
      if (!added) return
      if (context.playheadUs >= added.endUs)
        writePlayheadUs(transport.playhead, added.startUs)
      context.select({ scope: 'text', id: textId })
      context.openPanel(TEXT_TEMPLATES_TOOL)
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
    id: TEXT_TEMPLATES_TOOL,
    label: strings.textTemplates.title,
    icon: DashboardIcon,
    scope: 'text',
    order: 50,
    shortcut: ['Shift+T'],
    isVisible: (state) => {
      const text = selectedTextOf(state)
      return text !== undefined && (hasWords(state) || isInTextBlock(text))
    },
    panel: TextTemplatesPanel,
  },
  {
    id: TEXT_EDIT_TOOL,
    label: strings.editor.edit,
    icon: EditIcon,
    scope: 'text',
    order: 100,
    shortcut: ['Enter', 'E'],
    isVisible: hasWords,
    panel: TextEditPanel,
  },
  {
    id: 'text.duplicate',
    label: strings.timing.duplicate,
    icon: ContentCopyIcon,
    scope: 'text',
    order: 110,
    shortcut: ['D'],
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
    id: 'text.split',
    label: strings.editor.split,
    icon: ContentCutIcon,
    scope: 'text',
    order: 105,
    shortcut: ['S'],
    isVisible: (state) => {
      const text = selectedTextOf(state)
      return text !== undefined && !isCaption(text)
    },
    onPress: (context) => {
      const text = selectedTextOf(context)
      if (!text || !canSplitText(text, context.playheadUs)) return
      const nextId = crypto.randomUUID()
      context.edit((current) =>
        splitText(current, text.id, context.playheadUs, nextId)
      )
      context.select({ scope: 'text', id: nextId })
    },
  },
  {
    id: 'text.ungroup',
    label: strings.textDesigns.ungroup,
    icon: UngroupIcon,
    scope: 'text',
    order: 115,
    shortcut: ['Shift+G'],
    isVisible: (state) => {
      const text = selectedTextOf(state)
      return text !== undefined && isInTextBlock(text)
    },
    onPress: (context) => {
      const id = context.selection?.id
      if (id) context.edit((current) => ungroupText(current, id))
    },
  },
  {
    id: 'text.font',
    label: strings.textStyle.font,
    icon: FontDownloadIcon,
    scope: 'text',
    order: 150,
    shortcut: ['F'],
    isVisible: hasWords,
    panel: FontPanel,
  },
  {
    id: 'text.style',
    label: strings.text.style,
    icon: PaletteIcon,
    scope: 'text',
    order: 200,
    shortcut: ['C'],
    panel: TextStylePanel,
  },
  {
    id: 'text.animation',
    label: strings.textStyle.animation,
    icon: AnimationIcon,
    scope: 'text',
    order: 250,
    shortcut: ['A'],
    panel: TextAnimationPanel,
  },
  {
    id: 'text.delete',
    label: strings.common.delete,
    icon: DeleteIcon,
    scope: 'text',
    order: 1000,
    shortcut: ['Delete', 'Backspace'],
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteText(current, id))
      context.select(null)
    },
  },
]
