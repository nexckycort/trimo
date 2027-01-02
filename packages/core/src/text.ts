import { isDecoration } from './decorations.ts'
import { finiteOr, normalizeRotation } from './overlays.ts'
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
import { withRoomForStyle } from './text-block-reflow.ts'
import {
  blockMembers,
  insideCanvas,
  isInTextBlock,
  turnAround,
  ungrouped,
} from './text-block.ts'
import { textSizeRange } from './text-size.ts'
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
> & { box?: TextBox | null; highlight?: string | null }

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
      textWithStyle(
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
  style: TextStyle,
  shownSize?: number
): Project =>
  withRoomForStyle(
    project,
    updateText(project, textId, (text) =>
      textWithStyle(text, style, shownSize)
    ),
    textId
  )

export const setTextAnimation = (
  project: Project,
  textId: string,
  phase: TextAnimationPhase,
  patch: Partial<TextAnimation>
): Project =>
  updateText(project, textId, (text) => textWithAnimation(text, phase, patch))

export const textWithAnimation = (
  text: TextOverlay,
  phase: TextAnimationPhase,
  patch: Partial<TextAnimation>
): TextOverlay => {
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
}

const LETTER_US = 70_000
const WORD_US = 250_000

export const textWithAnimationKind = (
  text: TextOverlay,
  phase: TextAnimationPhase,
  kind: TextAnimationKind
): TextOverlay => {
  const current = phase === 'in' ? text.animIn : text.animOut
  return textWithAnimation(text, phase, {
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
): Project => updateText(project, textId, (text) => textWithLoop(text, patch))

export const textWithLoop = (
  text: TextOverlay,
  patch: Partial<TextLoop>
): TextOverlay => {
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
}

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

export const textWithStyle = (
  text: TextOverlay,
  style: TextStyle,
  shownSize?: number
): TextOverlay => {
  const next =
    style.text?.trim() && !isDecoration(text) ? style.text : text.text
  return withSpans(
    withHighlight(
      withBox(
        restyleBase(
          resized(written(text, next), style.size, shownSize),
          style,
          next
        ),
        style.box
      ),
      style.highlight
    ),
    remapSpans(text.text, next, text.spans ?? [])
  )
}

const written = (text: TextOverlay, next: string): TextOverlay => {
  const { sample, ...own } = text
  return sample === undefined || next === text.text ? text : own
}

const resized = (
  text: TextOverlay,
  wanted: number | undefined,
  shownSize = text.keyframes[0]?.size ?? text.size
): TextOverlay => {
  if (wanted === undefined) return text
  const range = textSizeRange(text)
  const size = clamp(finiteOr(wanted, text.size), range.min, range.max)
  if (!isInTextBlock(text) || text.keyframes.length === 0)
    return { ...text, size }
  const sizes = text.keyframes.map((keyframe) => keyframe.size)
  const scale = clamp(
    size / shownSize,
    range.min / Math.min(...sizes),
    range.max / Math.max(...sizes)
  )
  if (scale === 1) return { ...text, size }
  return {
    ...text,
    size,
    keyframes: text.keyframes.map((keyframe) => ({
      ...keyframe,
      size: keyframe.size * scale,
    })),
  }
}

const restyleBase = (
  text: TextOverlay,
  style: TextStyle,
  next: string
): TextOverlay => ({
  ...text,
  text: next,
  color: isHexColor(style.color) ? style.color : text.color,
  background: style.background ?? text.background,
  font: style.font?.trim() && !isDecoration(text) ? style.font : text.font,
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
    ...(next.tail && { tail: true }),
  }
  return text.box && sameBox(text.box, box) ? text : { ...text, box }
}

export const withHighlight = (
  text: TextOverlay,
  next: string | null | undefined
): TextOverlay => {
  if (next === null) {
    const { highlight, ...plain } = text
    return highlight === undefined ? text : plain
  }
  return isHexColor(next) && next !== text.highlight
    ? { ...text, highlight: next }
    : text
}

export const sameBox = (a: TextBox, b: TextBox) =>
  a.color === b.color &&
  a.radius === b.radius &&
  a.lines === b.lines &&
  a.tail === b.tail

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
  updateTextBlock(project, textId, (text) => {
    const nextStartUs = Math.max(0, Math.round(startUs))
    return {
      ...text,
      startUs: nextStartUs,
      endUs: nextStartUs + text.endUs - text.startUs,
    }
  })

export const textTrimRangeUs = (text: TextOverlay, edge: TrimEdge) =>
  edge === 'start'
    ? {
        minUs: -text.startUs,
        maxUs: Math.max(0, text.endUs - text.startUs - MIN_TEXT_US),
      }
    : { minUs: MIN_TEXT_US - (text.endUs - text.startUs), maxUs: Infinity }

export const trimText = (
  project: Project,
  textId: string,
  edge: TrimEdge,
  deltaUs: number
): Project =>
  updateTextBlock(project, textId, (text) => {
    const range = textTrimRangeUs(text, edge)
    const appliedUs = clamp(Math.round(deltaUs), range.minUs, range.maxUs)
    if (appliedUs === 0) return text
    if (edge === 'end') return { ...text, endUs: text.endUs + appliedUs }
    return {
      ...text,
      ...shiftedWordStarts(text, appliedUs),
      startUs: text.startUs + appliedUs,
      keyframes: text.keyframes.map((keyframe) => ({
        ...keyframe,
        offsetUs: keyframe.offsetUs - appliedUs,
      })),
    }
  })

const shiftedWordStarts = (text: TextOverlay, byUs: number) =>
  text.wordStartsUs && {
    wordStartsUs: text.wordStartsUs.map((startUs) => startUs - byUs),
  }

export const textRotationOf = (text: TextOverlay) => text.rotation ?? 0

export const rotateText = (
  project: Project,
  textId: string,
  degrees: number
): Project => {
  const pivot = project.texts.find((text) => text.id === textId)
  if (!pivot || !Number.isFinite(degrees)) return project
  const turn = normalizeRotation(degrees - textRotationOf(pivot))
  if (turn === 0) return project
  const aspect = project.canvas.width / project.canvas.height
  const turned = insideCanvas(
    blockMembers(project.texts, textId).map((text) => ({
      ...textWithRotation(text, textRotationOf(text) + turn),
      ...turnAround(text, pivot, turn, aspect),
      keyframes: text.keyframes.map((keyframe, index) => ({
        ...keyframe,
        ...turnAround(keyframe, pivot.keyframes[index] ?? pivot, turn, aspect),
      })),
    }))
  )
  return updateTextBlock(
    project,
    textId,
    (text) => turned.find((member) => member.id === text.id) ?? text
  )
}

export const textWithRotation = (
  text: TextOverlay,
  degrees: number
): TextOverlay => {
  const rotation = normalizeRotation(Number.isFinite(degrees) ? degrees : 0)
  return rotation === textRotationOf(text) ? text : { ...text, rotation }
}

export const deleteText = (project: Project, textId: string): Project => {
  const removed = blockMembers(project.texts, textId)
  if (removed.length === 0) return project
  return {
    ...project,
    texts: project.texts.filter((text) => !removed.includes(text)),
  }
}

export const duplicateText = (
  project: Project,
  textId: string,
  newTextId: string
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text) return project
  const lengthUs = text.endUs - text.startUs
  const startUs = Math.max(
    0,
    Math.min(text.endUs, projectEndUs(project) - lengthUs)
  )
  return withCopies(project, text, newTextId, (copy) => ({
    ...copy,
    startUs,
    endUs: startUs + lengthUs,
  }))
}

export const canSplitText = (
  text: Pick<TextOverlay, 'startUs' | 'endUs'>,
  atUs: number
) => atUs - text.startUs >= MIN_TEXT_US && text.endUs - atUs >= MIN_TEXT_US

export const splitText = (
  project: Project,
  textId: string,
  atUs: number,
  newTextId: string
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  const cutUs = Math.round(atUs)
  if (!text || !canSplitText(text, cutUs)) return project
  const copied = withCopies(project, text, newTextId, (copy) => ({
    ...copy,
    ...shiftedWordStarts(copy, cutUs - copy.startUs),
    startUs: cutUs,
    animIn: { ...copy.animIn, kind: 'none' },
    keyframes: copy.keyframes.map((keyframe) => ({
      ...keyframe,
      offsetUs: keyframe.offsetUs - (cutUs - copy.startUs),
    })),
  }))
  return updateTextBlock(copied, textId, (kept) => ({
    ...kept,
    endUs: cutUs,
    animOut: { ...kept.animOut, kind: 'none' },
  }))
}

export const ungroupText = (project: Project, textId: string): Project =>
  updateTextBlock(project, textId, ungrouped)

const withCopies = (
  project: Project,
  text: TextOverlay,
  newTextId: string,
  change: (copy: TextOverlay) => TextOverlay
): Project => {
  const members = blockMembers(project.texts, text.id)
  const last = project.texts.indexOf(members.at(-1)!)
  const taken = new Set(project.texts.map((other) => other.id))
  const copies = members.map((member, index) => {
    const id = member === text ? newTextId : `${newTextId}-${index}`
    return change({
      ...member,
      id: taken.has(id) ? `${id}-copy` : id,
      ...(member.block !== undefined && { block: newTextId }),
    })
  })
  return {
    ...project,
    texts: [
      ...project.texts.slice(0, last + 1),
      ...copies,
      ...project.texts.slice(last + 1),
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
  'highlight',
  'wordStartsUs',
  'unlinked',
  'block',
  'sample',
] as const

export const changedText = (
  text: TextOverlay,
  change: (text: TextOverlay) => TextOverlay
): TextOverlay => {
  const next = change(text)
  return TEXT_FIELDS.every((field) => next[field] === text[field]) ? text : next
}

export const updateText = (
  project: Project,
  textId: string,
  change: (text: TextOverlay) => TextOverlay
): Project => {
  const target = project.texts.find((text) => text.id === textId)
  if (!target) return project
  const next = changedText(target, change)
  if (next === target) return project
  return {
    ...project,
    texts: project.texts.map((text) => (text === target ? next : text)),
  }
}

export const updateTextBlock = (
  project: Project,
  textId: string,
  change: (text: TextOverlay) => TextOverlay
): Project =>
  blockMembers(project.texts, textId).reduce(
    (next, member) => updateText(next, member.id, change),
    project
  )
