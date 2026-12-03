import {
  type Background,
  type Canvas,
  canvasFor,
  DEFAULT_CANVAS,
  type Project,
} from './project.ts'
import { clamp } from './timeline.ts'

export const CANVAS_RATIOS = [
  'original',
  '9:16',
  '16:9',
  '1:1',
  '4:5',
  '3:4',
] as const
export type CanvasRatio = (typeof CANVAS_RATIOS)[number]

const CANVAS_LONG_SIDE = 1920

const RATIO_SIDES = {
  '9:16': { width: 9, height: 16 },
  '16:9': { width: 16, height: 9 },
  '1:1': { width: 1, height: 1 },
  '4:5': { width: 4, height: 5 },
  '3:4': { width: 3, height: 4 },
} satisfies Record<Exclude<CanvasRatio, 'original'>, unknown>

export const canvasForRatio = (
  project: Project,
  ratio: CanvasRatio
): Canvas => {
  if (ratio === 'original') return originalCanvas(project)
  const sides = RATIO_SIDES[ratio]
  const scale = CANVAS_LONG_SIDE / Math.max(sides.width, sides.height)
  return {
    width: even(sides.width * scale),
    height: even(sides.height * scale),
    fps: project.canvas.fps,
  }
}

export const canvasRatioOf = (project: Project): CanvasRatio | null =>
  CANVAS_RATIOS.find((ratio) =>
    sameSize(canvasForRatio(project, ratio), project.canvas)
  ) ?? null

export const setCanvasRatio = (
  project: Project,
  ratio: CanvasRatio
): Project => {
  const canvas = canvasForRatio(project, ratio)
  return sameSize(canvas, project.canvas) ? project : { ...project, canvas }
}

export const setBackground = (
  project: Project,
  background: Background
): Project => {
  const next: Background =
    background.kind === 'blur'
      ? { kind: 'blur', amount: clamp(background.amount, 0, 1) }
      : { kind: 'color', color: background.color.toLowerCase() }
  return sameBackground(next, project.background)
    ? project
    : { ...project, background: next }
}

const sameBackground = (next: Background, current: Background) => {
  if (next.kind === 'color')
    return (
      current.kind === 'color' && current.color.toLowerCase() === next.color
    )
  return current.kind === 'blur' && current.amount === next.amount
}

const originalCanvas = (project: Project): Canvas => {
  const first = project.clips[0]
  const asset = first && project.assets[first.assetId]
  if (!asset) return { ...DEFAULT_CANVAS, fps: project.canvas.fps }
  return canvasFor(asset, project.canvas.fps)
}

const sameSize = (a: Canvas, b: Canvas) =>
  a.width === b.width && a.height === b.height

const even = (value: number) => Math.round(value / 2) * 2
