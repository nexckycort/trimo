import {
  addMotionTitles,
  addText,
  canSplitText,
  deleteText,
  FIRST_DESIGN,
  isCaption,
  isDecoration,
  isInTextBlock,
  MIN_TEXT_US,
  projectDurationUs,
  splitText,
  ungroupText,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { deleteTool } from '../tools/media-actions'
import type { Tool, ToolState } from '../tools/types'
import { TextAnimationPanel } from './animation-panel'
import { applyDesign } from './designs'
import { FontPanel } from './font-panel'
import { revealAddedText } from './reveal-added-text'
import { TextTemplatesPanel } from './templates-panel'
import { TextEditHost } from './text-dialog'
import { TextStylePanel } from './text-style-panel'
import { duplicateSelectedText } from './use-text-actions'

const selectedText = (state: ToolState) =>
  state.selection?.scope === 'text'
    ? state.project.texts.find((text) => text.id === state.selection?.id)
    : undefined

const hasWords = (state: ToolState) => {
  const text = selectedText(state)
  return text !== undefined && !isDecoration(text)
}

const isGrouped = (state: ToolState) => {
  const text = selectedText(state)
  return text !== undefined && isInTextBlock(text)
}

export const textTools: Tool[] = [
  {
    id: 'text',
    label: strings.text.add,
    symbol: { ios: 'textformat', android: 'title', web: 'title' },
    scope: 'root',
    order: 300,
    menu: 'menu:text',
  },
  {
    id: 'text.add',
    label: strings.text.addText,
    symbol: {
      ios: 'character.textbox',
      android: 'text_fields',
      web: 'text_fields',
    },
    scope: 'menu:text',
    order: 100,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    onPress: (context) => {
      const textId = randomUUID()
      context.edit((current) =>
        addText(
          current,
          textId,
          context.playheadUs.get(),
          strings.text.placeholder
        )
      )
      revealAddedText(textId, context.playheadUs)
      context.select({ scope: 'text', id: textId })
      useEditor.getState().setEditingText(true)
    },
  },
  {
    id: 'text.design',
    label: strings.textDesigns.title,
    symbol: { ios: 'textformat.size', android: 'style', web: 'style' },
    scope: 'menu:text',
    order: 150,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    onPress: (context) => {
      const textId = randomUUID()
      const timeUs = context.playheadUs.get()
      context.edit((current) =>
        applyDesign(
          addText(current, textId, timeUs, strings.text.placeholder),
          textId,
          FIRST_DESIGN,
          timeUs
        )
      )
      revealAddedText(textId, context.playheadUs)
      context.select({ scope: 'text', id: textId })
      context.openPanel('text.templates')
    },
  },
  ...(['title', 'lowerThird', 'credits', 'telemetry'] as const).map(
    (preset, index): Tool => ({
      id: `text.motion.${preset}`,
      label: strings.motion[preset],
      scope: 'menu:text',
      order: 200 + index,
      symbol: { ios: 'sparkles', android: 'animation', web: 'animation' },
      isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
      onPress: (context) => {
        const id = randomUUID()
        const nextIds = [id, randomUUID()]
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
              startUs: context.playheadUs.get(),
              durationUs: 3_000_000,
            },
            () => queue.shift() ?? randomUUID()
          )
        })
        const added = useEditor
          .getState()
          .history.present.texts.find((text) => text.id === id)
        if (!added) return
        revealAddedText(id, context.playheadUs)
        context.select({ scope: 'text', id })
      },
    })
  ),
  {
    id: 'text.templates',
    label: strings.textTemplates.title,
    symbol: {
      ios: 'square.grid.2x2',
      android: 'dashboard',
      web: 'dashboard',
    },
    scope: 'text',
    order: 50,
    isVisible: (state) => hasWords(state) || isGrouped(state),
    get panel() {
      return TextTemplatesPanel
    },
  },
  {
    id: 'text.edit',
    label: strings.editor.edit,
    symbol: { ios: 'pencil', android: 'edit', web: 'edit' },
    scope: 'text',
    order: 100,
    isVisible: hasWords,
    onPress: () => useEditor.getState().setEditingText(true),
    host: TextEditHost,
  },
  {
    id: 'text.duplicate',
    label: strings.timing.duplicate,
    symbol: {
      ios: 'plus.square.on.square',
      android: 'content_copy',
      web: 'content_copy',
    },
    scope: 'text',
    order: 101,
    onPress: (context) => {
      const text = selectedText(context)
      if (text) duplicateSelectedText(text.id, context.playheadUs)
    },
  },
  {
    id: 'text.split',
    label: strings.editor.split,
    symbol: { ios: 'scissors', android: 'content_cut', web: 'content_cut' },
    scope: 'text',
    order: 105,
    isVisible: (state) => {
      const text = selectedText(state)
      return text !== undefined && !isCaption(text)
    },
    playheadRanges: (state) => {
      const text = selectedText(state)
      return text ? [text.startUs + MIN_TEXT_US, text.endUs - MIN_TEXT_US] : []
    },
    onPress: (context) => {
      const text = selectedText(context)
      const timeUs = context.playheadUs.get()
      if (!text || !canSplitText(text, timeUs)) return
      const nextId = randomUUID()
      context.edit((current) => splitText(current, text.id, timeUs, nextId))
      context.select({ scope: 'text', id: nextId })
    },
  },
  {
    id: 'text.ungroup',
    label: strings.textDesigns.ungroup,
    symbol: {
      ios: 'rectangle.3.group',
      android: 'ungroup',
      web: 'ungroup',
    },
    scope: 'text',
    order: 115,
    isVisible: isGrouped,
    onPress: (context) => {
      const id = context.selection?.id
      if (id) context.edit((current) => ungroupText(current, id))
    },
  },
  {
    id: 'text.font',
    label: strings.textStyle.font,
    symbol: {
      ios: 'textformat.alt',
      android: 'font_download',
      web: 'font_download',
    },
    scope: 'text',
    order: 150,
    isVisible: hasWords,
    get panel() {
      return FontPanel
    },
    snapPoints: [340, 560],
    coversTransport: true,
  },
  {
    id: 'text.style',
    label: strings.text.style,
    symbol: {
      ios: 'paintpalette',
      android: 'palette',
      web: 'palette',
    },
    scope: 'text',
    order: 200,
    get panel() {
      return TextStylePanel
    },
    coversTransport: true,
  },
  {
    id: 'text.animation',
    label: strings.textStyle.animation,
    symbol: { ios: 'sparkles', android: 'animation', web: 'animation' },
    scope: 'text',
    order: 250,
    get panel() {
      return TextAnimationPanel
    },
  },
  deleteTool('text', 1000, deleteText),
]
