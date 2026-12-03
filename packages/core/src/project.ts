import { Schema } from 'effect'

const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export const MediaKind = Schema.Literals(['video', 'image'])
export type MediaKind = typeof MediaKind.Type

export const Asset = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  kind: MediaKind,
  durationUs: NonNegativeInt,
  width: NonNegativeInt,
  height: NonNegativeInt,
})
export type Asset = typeof Asset.Type

export const Clip = Schema.Struct({
  id: Schema.String,
  assetId: Schema.String,
  inUs: NonNegativeInt,
  outUs: NonNegativeInt,
})
export type Clip = typeof Clip.Type

const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

export const Canvas = Schema.Struct({
  width: PositiveInt,
  height: PositiveInt,
  fps: PositiveInt,
})
export type Canvas = typeof Canvas.Type

export const PROJECT_VERSION = 1

export const Project = Schema.Struct({
  version: Schema.Literal(PROJECT_VERSION),
  id: Schema.String,
  name: Schema.String,
  createdAt: Schema.Number,
  updatedAt: Schema.Number,
  canvas: Canvas,
  assets: Schema.Record(Schema.String, Asset),
  clips: Schema.Array(Clip),
})
export type Project = typeof Project.Type

export const DEFAULT_CANVAS: Canvas = { width: 1080, height: 1920, fps: 30 }

export const createProject = (input: {
  id: string
  name: string
  now: number
}): Project => ({
  version: 1,
  id: input.id,
  name: input.name,
  createdAt: input.now,
  updatedAt: input.now,
  canvas: DEFAULT_CANVAS,
  assets: {},
  clips: [],
})

export const canvasFor = (asset: Asset, fps = DEFAULT_CANVAS.fps): Canvas => {
  const longSide = Math.max(asset.width, asset.height)
  if (longSide === 0) return DEFAULT_CANVAS
  const scale = 1920 / longSide
  return {
    width: even(asset.width * scale),
    height: even(asset.height * scale),
    fps,
  }
}

const even = (value: number) => Math.round(value / 2) * 2
