import { normalizeRotation } from './overlays.ts'
import {
  MAX_TEXT_LOOP_SPEED,
  MIN_TEXT_LOOP_SPEED,
  type Project,
  type TextAnimation,
  type TextAnimationKind,
  type TextBox,
  type TextLoop,
  type TextOverlay,
  type TextSpan,
  type TextStroke,
} from './project.ts'
import { isRevealing } from './text-animation.ts'
import {
  remapSpans,
  sameSpans,
  type SpanStyle,
  styleSpans,
  wordRanges,
} from './text-spans.ts'
import { clamp, projectEndUs, type TrimEdge } from './timeline.ts'

export const TEXT_DEFAULT_US = 3_000_000
export const MIN_TEXT_US = 500_000
export const MIN_TEXT_SIZE = 0.02
export const MAX_TEXT_SIZE = 0.2
export const SYSTEM_FONT = 'system'
export const MIN_STROKE_WIDTH = 0.02
export const MAX_STROKE_WIDTH = 0.3
export const MIN_TEXT_ANIMATION_US = 100_000
export const MAX_TEXT_ANIMATION_US = 2_000_000
export const MAX_TEXT_REVEAL_US = 10_000_000
export const TEXT_SAFE_AREA = {
  left: 0.08,
  right: 0.08,
  top: 0.08,
  bottom: 0.16,
}
export const DEFAULT_TEXT_ANIMATION: TextAnimation = {
  kind: 'none',
  durationUs: 400_000,
}

export const DEFAULT_TEXT_BOX = {
  color: '#000000',
  radius: 0.25,
  lines: false,
} satisfies TextBox

export const DEFAULT_TEXT_LOOP: TextLoop = { kind: 'none', speed: 1 }

export const textLoopOf = (text: TextOverlay) =>
  text.animLoop ?? DEFAULT_TEXT_LOOP

export const maxTextAnimationUs = (kind: TextAnimationKind) =>
  isRevealing(kind) ? MAX_TEXT_REVEAL_US : MAX_TEXT_ANIMATION_US

export type TextStyle = Partial<
  Pick<
    TextOverlay,
    | 'text'
    | 'size'
    | 'color'
    | 'background'
    | 'font'
    | 'align'
    | 'stroke'
    | 'shadow'
  >
> & { box?: TextBox | null }

export type TextAnimationPhase = 'in' | 'out'

export const addText = (
  project: Project,
  textId: string,
  atUs: number,
  text: string,
  style: TextStyle = {}
): Project => {
  const durationUs = projectEndUs(project)
  if (durationUs < MIN_TEXT_US || text.trim() === '') return project
  const startUs = clamp(Math.round(atUs), 0, durationUs - MIN_TEXT_US)
  return {
    ...project,
    texts: [
      ...project.texts,
      restyle(
        {
          id: textId,
          text,
          startUs,
          endUs: Math.min(startUs + TEXT_DEFAULT_US, durationUs),
          x: 0.5,
          y: 0.8,
          size: 0.06,
          color: '#ffffff',
          background: true,
          keyframes: [],
          font: SYSTEM_FONT,
          align: 'center',
          stroke: null,
          shadow: false,
          animIn: DEFAULT_TEXT_ANIMATION,
          animOut: DEFAULT_TEXT_ANIMATION,
        },
        style
      ),
    ],
  }
}

export const styleText = (
  project: Project,
  textId: string,
  style: TextStyle
): Project => updateText(project, textId, (text) => restyle(text, style))

export const setTextAnimation = (
  project: Project,
  textId: string,
  phase: TextAnimationPhase,
  patch: Partial<TextAnimation>
): Project =>
  updateText(project, textId, (text) => {
    const key = phase === 'in' ? 'animIn' : 'animOut'
    const current = text[key]
    const kind = patch.kind ?? current.kind
    const wantedUs = patch.durationUs ?? current.durationUs
    const durationUs = clamp(
      Math.round(Number.isFinite(wantedUs) ? wantedUs : current.durationUs),
      MIN_TEXT_ANIMATION_US,
      maxTextAnimationUs(kind)
    )
    const unit = patch.unit ?? current.unit
    const cursor = patch.cursor ?? current.cursor
    if (
      kind === current.kind &&
      durationUs === current.durationUs &&
      unit === current.unit &&
      cursor === current.cursor
    )
      return text
    return {
      ...text,
      [key]: {
        kind,
        durationUs,
        ...(unit !== undefined && { unit }),
        ...(cursor !== undefined && { cursor }),
      },
    }
  })

const LETTER_US = 70_000
const WORD_US = 250_000

export const chooseTextAnimation = (
  project: Project,
  textId: string,
  phase: TextAnimationPhase,
  kind: TextAnimationKind
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  const current = phase === 'in' ? text?.animIn : text?.animOut
  if (!text || !current) return project
  return setTextAnimation(project, textId, phase, {
    kind,
    durationUs:
      isRevealing(kind) === isRevealing(current.kind)
        ? current.durationUs
        : defaultTextAnimationUs(text, kind),
  })
}

const defaultTextAnimationUs = (text: TextOverlay, kind: TextAnimationKind) => {
  if (!isRevealing(kind)) return DEFAULT_TEXT_ANIMATION.durationUs
  const wantedUs =
    kind === 'words'
      ? wordRanges(text.text).length * WORD_US
      : text.text.length * LETTER_US
  return Math.min(wantedUs, (text.endUs - text.startUs) * 0.6)
}

export const setTextLoop = (
  project: Project,
  textId: string,
  patch: Partial<TextLoop>
): Project =>
  updateText(project, textId, (text) => {
    const current = textLoopOf(text)
    const kind = patch.kind ?? current.kind
    const wanted = patch.speed ?? current.speed
    const speed = clamp(
      Number.isFinite(wanted) ? wanted : current.speed,
      MIN_TEXT_LOOP_SPEED,
      MAX_TEXT_LOOP_SPEED
    )
    if (kind === current.kind && speed === current.speed) return text
    return { ...text, animLoop: { kind, speed } }
  })

export const styleTextRange = (
  project: Project,
  textId: string,
  start: number,
  end: number,
  style: SpanStyle
): Project =>
  updateText(project, textId, (text) =>
    withSpans(text, styleSpans(text.text, text.spans ?? [], start, end, style))
  )

const withSpans = (text: TextOverlay, spans: readonly TextSpan[]) =>
  sameSpans(text.spans, spans) ? text : { ...text, spans }

const restyle = (text: TextOverlay, style: TextStyle): TextOverlay => {
  const next = style.text?.trim() ? style.text : text.text
  return withSpans(
    withBox(restyleBase(text, style, next), style.box),
    remapSpans(text.text, next, text.spans ?? [])
  )
}

const restyleBase = (
  text: TextOverlay,
  style: TextStyle,
  next: string
): TextOverlay => ({
  ...text,
  text: next,
  size:
    style.size === undefined
      ? text.size
      : clamp(style.size, MIN_TEXT_SIZE, MAX_TEXT_SIZE),
  color: isHexColor(style.color) ? style.color : text.color,
  background: style.background ?? text.background,
  font: style.font?.trim() ? style.font : text.font,
  align: style.align ?? text.align,
  stroke: style.stroke === undefined ? text.stroke : stroke(text, style.stroke),
  shadow: style.shadow ?? text.shadow,
})

const withBox = (
  text: TextOverlay,
  next: TextBox | null | undefined
): TextOverlay => {
  if (next === undefined) return text
  if (next === null) {
    const { box, ...plain } = text
    return box ? plain : text
  }
  const current = text.box ?? DEFAULT_TEXT_BOX
  const box = {
    color: isHexColor(next.color) ? next.color : current.color,
    radius: clamp(
      Number.isFinite(next.radius) ? next.radius : current.radius,
      0,
      1
    ),
    lines: next.lines,
  }
  return text.box && sameBox(text.box, box) ? text : { ...text, box }
}

const sameBox = (a: TextBox, b: TextBox) =>
  a.color === b.color && a.radius === b.radius && a.lines === b.lines

const stroke = (text: TextOverlay, next: TextStroke | null) => {
  if (next === null) return null
  const color = isHexColor(next.color)
    ? next.color
    : (text.stroke?.color ?? '#000000')
  const width = clamp(
    Number.isFinite(next.width) ? next.width : MIN_STROKE_WIDTH,
    MIN_STROKE_WIDTH,
    MAX_STROKE_WIDTH
  )
  return text.stroke?.color === color && text.stroke.width === width
    ? text.stroke
    : { color, width }
}

const isHexColor = (color: string | undefined): color is string =>
  color !== undefined && /^#[0-9a-f]{6}$/i.test(color)

export const moveText = (
  project: Project,
  textId: string,
  startUs: number
): Project =>
  updateText(project, textId, (text) => {
    const nextStartUs = Math.max(0, Math.round(startUs))
    return {
      ...text,
      startUs: nextStartUs,
      endUs: nextStartUs + text.endUs - text.startUs,
    }
  })

export const textTrimRangeUs = (text: TextOverlay, edge: TrimEdge) =>
  edge === 'start'
    ? { minUs: -text.startUs, maxUs: text.endUs - text.startUs - MIN_TEXT_US }
    : { minUs: MIN_TEXT_US - (text.endUs - text.startUs), maxUs: Infinity }

export const trimText = (
  project: Project,
  textId: string,
  edge: TrimEdge,
  deltaUs: number
): Project =>
  updateText(project, textId, (text) => {
    const range = textTrimRangeUs(text, edge)
    const appliedUs = clamp(Math.round(deltaUs), range.minUs, range.maxUs)
    if (appliedUs === 0) return text
    if (edge === 'end') return { ...text, endUs: text.endUs + appliedUs }
    return {
      ...text,
      startUs: text.startUs + appliedUs,
      keyframes: text.keyframes.map((keyframe) => ({
        ...keyframe,
        offsetUs: keyframe.offsetUs - appliedUs,
      })),
    }
  })

export const positionText = (
  project: Project,
  textId: string,
  x: number,
  y: number
): Project =>
  updateText(project, textId, (text) => ({
    ...text,
    x: clamp(x, 0, 1),
    y: clamp(y, 0, 1),
  }))

export const textRotationOf = (text: TextOverlay) => text.rotation ?? 0

export const rotateText = (
  project: Project,
  textId: string,
  degrees: number
): Project =>
  updateText(project, textId, (text) => textWithRotation(text, degrees))

export const textWithRotation = (
  text: TextOverlay,
  degrees: number
): TextOverlay => {
  const rotation = normalizeRotation(Number.isFinite(degrees) ? degrees : 0)
  return rotation === textRotationOf(text) ? text : { ...text, rotation }
}

export const deleteText = (project: Project, textId: string): Project => {
  const texts = project.texts.filter((text) => text.id !== textId)
  if (texts.length === project.texts.length) return project
  return { ...project, texts }
}

export const duplicateText = (
  project: Project,
  textId: string,
  newTextId: string
): Project => {
  const index = project.texts.findIndex((text) => text.id === textId)
  const text = project.texts[index]
  if (!text) return project
  const lengthUs = text.endUs - text.startUs
  const startUs = Math.max(
    0,
    Math.min(text.endUs, projectEndUs(project) - lengthUs)
  )
  return {
    ...project,
    texts: [
      ...project.texts.slice(0, index + 1),
      { ...text, id: newTextId, startUs, endUs: startUs + lengthUs },
      ...project.texts.slice(index + 1),
    ],
  }
}

const TEXT_FIELDS = [
  'text',
  'startUs',
  'endUs',
  'x',
  'y',
  'size',
  'color',
  'background',
  'box',
  'keyframes',
  'font',
  'align',
  'stroke',
  'shadow',
  'animIn',
  'animOut',
  'animLoop',
  'rotation',
  'spans',
  'unlinked',
] as const

export const updateText = (
  project: Project,
  textId: string,
  change: (text: TextOverlay) => TextOverlay
): Project => {
  const target = project.texts.find((text) => text.id === textId)
  if (!target) return project
  const next = change(target)
  if (TEXT_FIELDS.every((field) => next[field] === target[field]))
    return project
  return {
    ...project,
    texts: project.texts.map((text) => (text === target ? next : text)),
  }
}
