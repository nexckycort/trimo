import { textPalette } from '@trimo/theme'
import type {
  TextBox,
  Project,
  TextAlign,
  TextAnimation,
  TextOverlay,
  TextStroke,
} from './project.ts'
import { withRoomForStyle } from './text-block-reflow.ts'
import {
  DEFAULT_TEXT_ANIMATION,
  sameBox,
  SYSTEM_FONT,
  textWithStyle,
  updateText,
} from './text.ts'

type TemplateShape = {
  id: string
  font: string
  color: string
  background: boolean
  box?: TextBox
  stroke: TextStroke | null
  shadow: boolean
  align: TextAlign
  animIn: TextAnimation
  animOut: TextAnimation
}

const fade = { kind: 'fade', durationUs: 300_000 } as const
const pop = { kind: 'pop', durationUs: 350_000 } as const
const slideUp = { kind: 'slideUp', durationUs: 400_000 } as const
const bounce = { kind: 'bounce', durationUs: 600_000 } as const
const typewriter = { kind: 'typewriter', durationUs: 1_200_000 } as const

export const TEXT_TEMPLATES = [
  {
    id: 'title',
    font: 'Poppins-Bold',
    color: '#ffffff',
    background: false,
    stroke: { color: '#000000', width: 0.12 },
    shadow: false,
    align: 'center',
    animIn: pop,
    animOut: fade,
  },
  {
    id: 'impact',
    font: 'Anton-Regular',
    color: '#ffd60a',
    background: false,
    stroke: { color: '#000000', width: 0.16 },
    shadow: true,
    align: 'center',
    animIn: pop,
    animOut: DEFAULT_TEXT_ANIMATION,
  },
  {
    id: 'message',
    font: SYSTEM_FONT,
    color: textPalette.white,
    background: true,
    box: { color: textPalette.blue, radius: 1, lines: false, tail: true },
    stroke: null,
    shadow: false,
    align: 'center',
    animIn: pop,
    animOut: fade,
  },
  {
    id: 'vlog',
    font: 'Pacifico-Regular',
    color: '#ffffff',
    background: false,
    stroke: { color: '#ff5fa2', width: 0.14 },
    shadow: false,
    align: 'center',
    animIn: slideUp,
    animOut: fade,
  },
  {
    id: 'pastel',
    font: 'Lobster-Regular',
    color: '#ffd1e8',
    background: false,
    stroke: { color: '#7b4fc9', width: 0.1 },
    shadow: false,
    align: 'center',
    animIn: bounce,
    animOut: fade,
  },
  {
    id: 'caption',
    font: 'Poppins-Bold',
    color: '#ffffff',
    background: true,
    stroke: null,
    shadow: false,
    align: 'center',
    animIn: fade,
    animOut: fade,
  },
  {
    id: 'neon',
    font: 'Poppins-Bold',
    color: '#ffffff',
    background: false,
    stroke: { color: '#ff2bd6', width: 0.14 },
    shadow: true,
    align: 'center',
    animIn: fade,
    animOut: fade,
  },
  {
    id: 'headline',
    font: 'BebasNeue-Regular',
    color: '#ffffff',
    background: false,
    stroke: null,
    shadow: true,
    align: 'center',
    animIn: slideUp,
    animOut: fade,
  },
  {
    id: 'diary',
    font: 'SpaceMono-Bold',
    color: '#ffffff',
    background: true,
    stroke: null,
    shadow: false,
    align: 'center',
    animIn: typewriter,
    animOut: fade,
  },
  {
    id: 'marker',
    font: 'PermanentMarker-Regular',
    color: '#ff453a',
    background: false,
    stroke: { color: '#ffffff', width: 0.12 },
    shadow: false,
    align: 'center',
    animIn: pop,
    animOut: DEFAULT_TEXT_ANIMATION,
  },
  {
    id: 'magazine',
    font: 'AbrilFatface-Regular',
    color: '#ffffff',
    background: false,
    stroke: null,
    shadow: true,
    align: 'center',
    animIn: fade,
    animOut: fade,
  },
  {
    id: 'retro',
    font: 'Anton-Regular',
    color: '#ff9f0a',
    background: false,
    stroke: { color: '#3a0ca3', width: 0.18 },
    shadow: false,
    align: 'center',
    animIn: bounce,
    animOut: DEFAULT_TEXT_ANIMATION,
  },
  {
    id: 'subtle',
    font: SYSTEM_FONT,
    color: '#ffffff',
    background: false,
    stroke: null,
    shadow: true,
    align: 'center',
    animIn: fade,
    animOut: fade,
  },
] as const satisfies readonly TemplateShape[]

export type TextTemplate = (typeof TEXT_TEMPLATES)[number]
export type TextTemplateId = TextTemplate['id']

export const applyTextTemplate = (
  project: Project,
  textId: string,
  templateId: TextTemplateId
): Project =>
  withRoomForStyle(
    project,
    updateText(project, textId, (text) => textWithTemplate(text, templateId)),
    textId
  )

export const textWithTemplate = (
  text: TextOverlay,
  templateId: TextTemplateId
): TextOverlay => {
  const template: TemplateShape | undefined = TEXT_TEMPLATES.find(
    (option) => option.id === templateId
  )
  if (!template) return text
  return {
    ...textWithStyle(text, {
      font: template.font,
      color: template.color,
      background: template.background,
      box: template.box ?? null,
      stroke: template.stroke,
      shadow: template.shadow,
      align: template.align,
    }),
    animIn: sameAnimation(text.animIn, template.animIn)
      ? text.animIn
      : template.animIn,
    animOut: sameAnimation(text.animOut, template.animOut)
      ? text.animOut
      : template.animOut,
  }
}

const sameAnimation = (a: TextAnimation, b: TextAnimation) =>
  a.kind === b.kind &&
  a.durationUs === b.durationUs &&
  a.unit === b.unit &&
  a.cursor === b.cursor

export const textTemplateOf = (text: TextOverlay) =>
  TEXT_TEMPLATES.find(
    (template: TemplateShape) =>
      (template.box
        ? text.box && sameBox(template.box, text.box)
        : !text.box) &&
      template.font === text.font &&
      template.color === text.color.toLowerCase() &&
      template.background === text.background &&
      template.stroke?.color === text.stroke?.color?.toLowerCase() &&
      template.stroke?.width === text.stroke?.width &&
      template.shadow === text.shadow &&
      template.align === text.align &&
      template.animIn.kind === text.animIn.kind &&
      template.animOut.kind === text.animOut.kind
  )?.id
