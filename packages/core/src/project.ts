import { Schema } from 'effect'
import {
  Adjustments,
  BlendMode,
  Chroma,
  ClipLut,
  Lut,
  Mask,
} from './look-schema.ts'
import { VoiceFilter } from './voice-filter.ts'

const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const ascendingOffsets = Schema.makeFilter(
  (keyframes: readonly { offsetUs: number }[]) =>
    keyframes.every(
      (keyframe, index) =>
        index === 0 || keyframe.offsetUs > keyframes[index - 1]!.offsetUs
    )
)

const ascendingRange = Schema.makeFilter(
  (range: { inUs: number; outUs: number }) => range.inUs < range.outUs
)

const uniqueIds = Schema.makeFilter(
  (items: readonly { id: string }[]) =>
    new Set(items.map((item) => item.id)).size === items.length
)

const keyedById = Schema.makeFilter(
  (record: Readonly<Record<string, { id: string }>>) =>
    Object.entries(record).every(([key, value]) => key === value.id)
)

const Unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))

export const MediaKind = Schema.Literals(['video', 'image', 'audio'])
export type MediaKind = typeof MediaKind.Type

export const FilterKind = Schema.Literals([
  'mono',
  'sepia',
  'vivid',
  'warm',
  'cool',
  'fade',
  'goldenNight',
  'highSaturation',
  'tealOrange',
  'lasVegas',
  'orangeGreen',
  'goodNight',
])
export type FilterKind = typeof FilterKind.Type

export const Asset = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  kind: MediaKind,
  durationUs: NonNegativeInt,
  width: NonNegativeInt,
  height: NonNegativeInt,
})
export type Asset = typeof Asset.Type

export const MIN_SPEED = 0.1
export const MAX_SPEED = 10

const Speed = Schema.Finite.check(
  Schema.isBetween({ minimum: MIN_SPEED, maximum: MAX_SPEED })
)

export const ReversedMedia = Schema.Struct({
  assetId: Schema.String,
  inUs: NonNegativeInt,
  outUs: NonNegativeInt,
}).check(ascendingRange)
export type ReversedMedia = typeof ReversedMedia.Type

export const EASINGS = [
  'hold',
  'linear',
  'easeIn',
  'easeOut',
  'easeInOut',
] as const

export const Easing = Schema.Literals(EASINGS)
export type Easing = typeof Easing.Type

export const MIN_TRANSFORM_POSITION = -4
export const MAX_TRANSFORM_POSITION = 5

const TransformPosition = Schema.Finite.check(
  Schema.isBetween({
    minimum: MIN_TRANSFORM_POSITION,
    maximum: MAX_TRANSFORM_POSITION,
  })
)

export const Transform = Schema.Struct({
  x: TransformPosition,
  y: TransformPosition,
  scale: Schema.Finite.check(Schema.isBetween({ minimum: 0.05, maximum: 4 })),
  rotation: Schema.Finite.check(
    Schema.isBetween({ minimum: -180, maximum: 180 })
  ),
  opacity: Unit,
})
export type Transform = typeof Transform.Type

export const Keyframe = Schema.Struct({
  offsetUs: Schema.Int,
  transform: Transform,
  easing: Easing,
})
export type Keyframe = typeof Keyframe.Type

export const Crop = Schema.Struct({
  left: Unit,
  top: Unit,
  right: Unit,
  bottom: Unit,
}).check(
  Schema.makeFilter(
    (crop: { left: number; top: number; right: number; bottom: number }) =>
      crop.left + crop.right < 1 && crop.top + crop.bottom < 1
  )
)
export type Crop = typeof Crop.Type
export const Cutout = Schema.Struct({
  matteAssetId: Schema.String,
  inUs: NonNegativeInt,
  outUs: NonNegativeInt,
}).check(ascendingRange)
export type Cutout = typeof Cutout.Type

export const TransitionKind = Schema.Literals([
  'fade',
  'dissolve',
  'slideLeft',
  'slideRight',
  'slideUp',
  'zoomIn',
  'zoomOut',
  'wipe',
  'blur',
  'flash',
  'glitch',
  'spin',
  'zoomBlur',
  'slideDown',
])
export type TransitionKind = typeof TransitionKind.Type

export const MAX_TRANSITION_US = 2_000_000

export const Transition = Schema.Struct({
  kind: TransitionKind,
  durationUs: NonNegativeInt.check(
    Schema.isLessThanOrEqualTo(MAX_TRANSITION_US)
  ),
})
export type Transition = typeof Transition.Type

export const EffectKind = Schema.Literals([
  'glitch',
  'shake',
  'flash',
  'zoomPulse',
  'vhs',
  'motionBlur',
  'vignette',
  'sparkle',
  'mirror',
])
export type EffectKind = typeof EffectKind.Type

export const ClipEffect = Schema.Struct({ kind: EffectKind, intensity: Unit })
export type ClipEffect = typeof ClipEffect.Type

export const ClipStabilize = Schema.Struct({ strength: Unit })
export type ClipStabilize = typeof ClipStabilize.Type

export const ClipAnimationKind = Schema.Literals([
  'fade',
  'zoomIn',
  'zoomOut',
  'slideLeft',
  'slideRight',
  'slideUp',
  'slideDown',
  'spin',
])
export type ClipAnimationKind = typeof ClipAnimationKind.Type

export const MAX_CLIP_ANIMATION_US = 2_000_000

export const ClipAnimation = Schema.Struct({
  kind: ClipAnimationKind,
  durationUs: NonNegativeInt.check(
    Schema.isLessThanOrEqualTo(MAX_CLIP_ANIMATION_US)
  ),
})
export type ClipAnimation = typeof ClipAnimation.Type

export const Clip = Schema.Struct({
  id: Schema.String,
  assetId: Schema.String,
  inUs: NonNegativeInt,
  outUs: NonNegativeInt,
  volume: Unit,
  filter: Schema.NullOr(FilterKind),
  filterIntensity: Schema.optionalKey(Unit),
  fadeInUs: NonNegativeInt,
  fadeOutUs: NonNegativeInt,
  speed: Speed,
  reversed: Schema.NullOr(ReversedMedia),
  adjust: Schema.optionalKey(Adjustments),
  lut: Schema.optionalKey(Schema.NullOr(ClipLut)),
  effect: Schema.optionalKey(Schema.NullOr(ClipEffect)),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  stabilize: Schema.optionalKey(Schema.NullOr(ClipStabilize)),
  noiseReduction: Schema.optionalKey(Unit),
  voiceFilter: Schema.optionalKey(VoiceFilter),
  enhanceVoice: Schema.optionalKey(Schema.Boolean),
  transform: Transform,
  crop: Crop,
  flipX: Schema.Boolean,
  flipY: Schema.Boolean,
  keyframes: Schema.Array(Keyframe).check(ascendingOffsets),
  transition: Schema.optionalKey(Schema.NullOr(Transition)),
  animIn: Schema.optionalKey(Schema.NullOr(ClipAnimation)),
  animOut: Schema.optionalKey(Schema.NullOr(ClipAnimation)),
}).check(
  ascendingRange,
  Schema.makeFilter(
    (clip: { inUs: number; outUs: number; speed: number }) =>
      Math.round((clip.outUs - clip.inUs) / clip.speed) > 0
  )
)
export type Clip = typeof Clip.Type

export const TextKeyframe = Schema.Struct({
  offsetUs: Schema.Int,
  x: Unit,
  y: Unit,
  size: Unit,
  easing: Easing,
})
export type TextKeyframe = typeof TextKeyframe.Type

const HexColor = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i))

export const TextAnimationKind = Schema.Literals([
  'none',
  'fade',
  'slideUp',
  'slideDown',
  'pop',
  'typewriter',
  'bounce',
  'slideLeft',
  'slideRight',
  'zoom',
  'blur',
  'spin',
  'glow',
  'words',
])
export type TextAnimationKind = typeof TextAnimationKind.Type

export const TextAnimationUnit = Schema.Literals(['letter', 'word'])
export type TextAnimationUnit = typeof TextAnimationUnit.Type

export const TextAnimation = Schema.Struct({
  kind: TextAnimationKind,
  durationUs: NonNegativeInt,
  unit: Schema.optionalKey(TextAnimationUnit),
  cursor: Schema.optionalKey(Schema.Boolean),
})
export type TextAnimation = typeof TextAnimation.Type

export const TextLoopKind = Schema.Literals([
  'none',
  'pulse',
  'float',
  'blink',
  'shake',
  'bounce',
  'wave',
  'glow',
])
export type TextLoopKind = typeof TextLoopKind.Type

export const MIN_TEXT_LOOP_SPEED = 0.25
export const MAX_TEXT_LOOP_SPEED = 3

export const TextLoop = Schema.Struct({
  kind: TextLoopKind,
  speed: Schema.Finite.check(
    Schema.isBetween({
      minimum: MIN_TEXT_LOOP_SPEED,
      maximum: MAX_TEXT_LOOP_SPEED,
    })
  ),
})
export type TextLoop = typeof TextLoop.Type

export const TextAlign = Schema.Literals(['left', 'center', 'right'])
export type TextAlign = typeof TextAlign.Type

export const TextStroke = Schema.Struct({ color: HexColor, width: Unit })
export type TextStroke = typeof TextStroke.Type

export const TextBox = Schema.Struct({
  color: HexColor,
  radius: Unit,
  lines: Schema.Boolean,
  tail: Schema.optionalKey(Schema.Boolean),
})
export type TextBox = typeof TextBox.Type

export const MIN_SPAN_SCALE = 0.5
export const MAX_SPAN_SCALE = 2

export const TextSpan = Schema.Struct({
  start: NonNegativeInt,
  end: NonNegativeInt,
  font: Schema.optionalKey(Schema.String),
  color: Schema.optionalKey(HexColor),
  sizeScale: Schema.optionalKey(
    Schema.Finite.check(
      Schema.isBetween({ minimum: MIN_SPAN_SCALE, maximum: MAX_SPAN_SCALE })
    )
  ),
}).check(
  Schema.makeFilter(
    (span: { start: number; end: number }) => span.start < span.end
  )
)
export type TextSpan = typeof TextSpan.Type

export const ImportedFont = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  uri: Schema.String,
})
export type ImportedFont = typeof ImportedFont.Type

export const TextOverlay = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  startUs: NonNegativeInt,
  endUs: NonNegativeInt,
  x: Unit,
  y: Unit,
  size: Unit,
  color: HexColor,
  background: Schema.Boolean,
  box: Schema.optionalKey(TextBox),
  keyframes: Schema.Array(TextKeyframe).check(ascendingOffsets),
  group: Schema.optionalKey(Schema.Literal('captions')),
  unlinked: Schema.optionalKey(Schema.Boolean),
  block: Schema.optionalKey(Schema.String),
  sample: Schema.optionalKey(Schema.Boolean),
  font: Schema.String,
  align: TextAlign,
  stroke: Schema.NullOr(TextStroke),
  shadow: Schema.Boolean,
  animIn: TextAnimation,
  animOut: TextAnimation,
  animLoop: Schema.optionalKey(TextLoop),
  rotation: Schema.optionalKey(
    Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 }))
  ),
  spans: Schema.optionalKey(Schema.Array(TextSpan)),
  highlight: Schema.optionalKey(HexColor),
  wordStartsUs: Schema.optionalKey(Schema.Array(Schema.Int)),
}).check(
  Schema.makeFilter(
    (text: { startUs: number; endUs: number }) => text.startUs < text.endUs
  )
)
export type TextOverlay = typeof TextOverlay.Type

export const MIN_DUCK_DB = 3
export const MAX_DUCK_DB = 30
export const MIN_DUCK_ATTACK_US = 20_000
export const MAX_DUCK_ATTACK_US = 2_000_000
export const MIN_DUCK_RELEASE_US = 50_000
export const MAX_DUCK_RELEASE_US = 5_000_000

export const AudioDuck = Schema.Struct({
  amountDb: Schema.Finite.check(
    Schema.isBetween({ minimum: MIN_DUCK_DB, maximum: MAX_DUCK_DB })
  ),
  attackUs: Schema.Int.check(
    Schema.isBetween({
      minimum: MIN_DUCK_ATTACK_US,
      maximum: MAX_DUCK_ATTACK_US,
    })
  ),
  releaseUs: Schema.Int.check(
    Schema.isBetween({
      minimum: MIN_DUCK_RELEASE_US,
      maximum: MAX_DUCK_RELEASE_US,
    })
  ),
})
export type AudioDuck = typeof AudioDuck.Type

export const VoiceActivity = Schema.Struct({
  fromUs: NonNegativeInt,
  toUs: NonNegativeInt,
  ranges: Schema.Array(
    Schema.Struct({ startUs: NonNegativeInt, endUs: NonNegativeInt }).check(
      Schema.makeFilter(
        (range: { startUs: number; endUs: number }) =>
          range.startUs < range.endUs
      )
    )
  ),
}).check(
  Schema.makeFilter(
    (activity: {
      fromUs: number
      toUs: number
      ranges: readonly { startUs: number; endUs: number }[]
    }) =>
      activity.fromUs <= activity.toUs &&
      activity.ranges.every(
        (range) =>
          range.startUs >= activity.fromUs && range.endUs <= activity.toUs
      )
  )
)
export type VoiceActivity = typeof VoiceActivity.Type

export const AudioClip = Schema.Struct({
  id: Schema.String,
  assetId: Schema.String,
  startUs: NonNegativeInt,
  inUs: NonNegativeInt,
  outUs: NonNegativeInt,
  volume: Unit,
  fadeInUs: NonNegativeInt,
  fadeOutUs: NonNegativeInt,
  track: NonNegativeInt,
  speed: Schema.optionalKey(Speed),
  noiseReduction: Schema.optionalKey(Unit),
  voiceFilter: Schema.optionalKey(VoiceFilter),
  enhanceVoice: Schema.optionalKey(Schema.Boolean),
  voice: Schema.optionalKey(Schema.Boolean),
  duck: Schema.optionalKey(AudioDuck),
}).check(ascendingRange)
export type AudioClip = typeof AudioClip.Type

export const AudioTrack = Schema.Struct({ muted: Schema.Boolean })
export type AudioTrack = typeof AudioTrack.Type

export const FilterSegment = Schema.Struct({
  id: Schema.String,
  startUs: NonNegativeInt,
  endUs: NonNegativeInt,
  kind: FilterKind,
  intensity: Unit,
}).check(
  Schema.makeFilter(
    (filter: { startUs: number; endUs: number }) =>
      filter.startUs < filter.endUs
  )
)
export type FilterSegment = typeof FilterSegment.Type

export const Overlay = Schema.Struct({
  id: Schema.String,
  assetId: Schema.String,
  startUs: NonNegativeInt,
  inUs: NonNegativeInt,
  outUs: NonNegativeInt,
  transform: Transform,
  keyframes: Schema.Array(Keyframe).check(ascendingOffsets),
  volume: Unit,
  adjust: Schema.optionalKey(Adjustments),
  chroma: Schema.optionalKey(Schema.NullOr(Chroma)),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  blend: Schema.optionalKey(BlendMode),
  cutout: Schema.optionalKey(Schema.NullOr(Cutout)),
  cutoutFeather: Schema.optionalKey(Unit),
}).check(ascendingRange)
export type Overlay = typeof Overlay.Type

export const Marker = Schema.Struct({
  id: Schema.String,
  timeUs: NonNegativeInt,
})
export type Marker = typeof Marker.Type

const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

export const Canvas = Schema.Struct({
  width: PositiveInt,
  height: PositiveInt,
  fps: PositiveInt,
})
export type Canvas = typeof Canvas.Type

export const Background = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('color'), color: HexColor }),
  Schema.Struct({ kind: Schema.Literal('blur'), amount: Unit }),
])
export type Background = typeof Background.Type

export const PROJECT_VERSION = 7

export const Project = Schema.Struct({
  version: Schema.Literal(PROJECT_VERSION),
  id: Schema.String,
  name: Schema.String,
  createdAt: Schema.Number,
  updatedAt: Schema.Number,
  canvas: Canvas,
  background: Background,
  assets: Schema.Record(Schema.String, Asset).check(keyedById),
  clips: Schema.Array(Clip).check(uniqueIds),
  texts: Schema.Array(TextOverlay).check(uniqueIds),
  audioClips: Schema.Array(AudioClip).check(uniqueIds),
  audioTracks: Schema.Array(AudioTrack),
  overlays: Schema.Array(Overlay).check(uniqueIds),
  markers: Schema.Array(Marker).check(uniqueIds),
  filters: Schema.optionalKey(Schema.Array(FilterSegment).check(uniqueIds)),
  mainTrackMuted: Schema.optionalKey(Schema.Boolean),
  voiceActivity: Schema.optionalKey(
    Schema.Record(Schema.String, VoiceActivity)
  ),
  luts: Schema.optionalKey(Schema.Record(Schema.String, Lut).check(keyedById)),
  fonts: Schema.optionalKey(
    Schema.Record(Schema.String, ImportedFont).check(keyedById)
  ),
})
export type Project = typeof Project.Type

export const DEFAULT_CANVAS: Canvas = { width: 1080, height: 1920, fps: 30 }

export const DEFAULT_BACKGROUND: Background = {
  kind: 'color',
  color: '#000000',
}

export const CLIP_TRANSFORM: Transform = {
  x: 0.5,
  y: 0.5,
  scale: 1,
  rotation: 0,
  opacity: 1,
}

export const NO_CROP: Crop = { left: 0, top: 0, right: 0, bottom: 0 }

export const CLIP_FRAMING = {
  transform: CLIP_TRANSFORM,
  crop: NO_CROP,
  flipX: false,
  flipY: false,
  keyframes: [],
} satisfies Pick<Clip, 'transform' | 'crop' | 'flipX' | 'flipY' | 'keyframes'>

export const createProject = (input: {
  id: string
  name: string
  now: number
}): Project => ({
  version: PROJECT_VERSION,
  id: input.id,
  name: input.name,
  createdAt: input.now,
  updatedAt: input.now,
  canvas: DEFAULT_CANVAS,
  background: DEFAULT_BACKGROUND,
  assets: {},
  clips: [],
  texts: [],
  audioClips: [],
  audioTracks: [],
  overlays: [],
  markers: [],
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

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2)
