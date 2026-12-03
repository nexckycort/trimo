import type { Project, TextOverlay } from './project.ts'
import { clamp, projectDurationUs, type TrimEdge } from './timeline.ts'

export const TEXT_DEFAULT_US = 3_000_000
export const MIN_TEXT_US = 500_000
export const MIN_TEXT_SIZE = 0.02
export const MAX_TEXT_SIZE = 0.2

export type TextStyle = Partial<
  Pick<TextOverlay, 'text' | 'size' | 'color' | 'background'>
>

export const addText = (
  project: Project,
  textId: string,
  atUs: number,
  text: string
): Project => {
  const durationUs = projectDurationUs(project)
  if (durationUs < MIN_TEXT_US || text.trim() === '') return project
  const startUs = clamp(Math.round(atUs), 0, durationUs - MIN_TEXT_US)
  return {
    ...project,
    texts: [
      ...project.texts,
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
      },
    ],
  }
}

export const styleText = (
  project: Project,
  textId: string,
  style: TextStyle
): Project =>
  updateText(project, textId, (text) => ({
    ...text,
    text: style.text?.trim() ? style.text : text.text,
    size:
      style.size === undefined
        ? text.size
        : clamp(style.size, MIN_TEXT_SIZE, MAX_TEXT_SIZE),
    color:
      style.color && /^#[0-9a-f]{6}$/i.test(style.color)
        ? style.color
        : text.color,
    background: style.background ?? text.background,
  }))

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

export const deleteText = (project: Project, textId: string): Project => {
  const texts = project.texts.filter((text) => text.id !== textId)
  if (texts.length === project.texts.length) return project
  return { ...project, texts }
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
  'keyframes',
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
