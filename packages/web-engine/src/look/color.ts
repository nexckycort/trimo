import {
  type Adjustments,
  type EngineFilter,
  FILTER_GRADES,
  type FilterGrade,
  type FilterKind,
} from '@trimo/core'

const LUMA = [0.2126, 0.7152, 0.0722] as const
const CHANNELS = [0, 1, 2] as const

const matrix = (coefficient: (row: number, column: number) => number) =>
  new Float32Array(
    Array.from({ length: 16 }, (_, index) => {
      const row = index % 4
      const column = index >> 2
      return row < 3 ? coefficient(row, column) : Number(column === 3)
    })
  )

export const IDENTITY = matrix((row, column) => Number(row === column))

const controls = (
  amount: number,
  gain: number,
  offset: number,
  scale: readonly number[],
  exposure = 1,
  fade = 0
) =>
  matrix(
    (row, column) =>
      (1 - fade * 0.25) *
        scale[row]! *
        (column === 3
          ? (offset - 0.5) * gain + 0.5
          : ((1 - amount) * LUMA[column]! + (row === column ? amount : 0)) *
            gain *
            exposure) +
      (column === 3 ? fade * 0.2 : 0)
  )

const grade = (kind: FilterGrade) =>
  matrix((row, column) => FILTER_GRADES[kind][row * 4 + column]!)

const contrast = (value: number) => (1 + value) / (1.0001 - value)
const UNIT_SCALE = [1, 1, 1]
const PRESETS: Record<FilterKind, Float32Array> = {
  mono: controls(0, 1, 0, UNIT_SCALE),
  sepia: new Float32Array([
    0.393, 0.349, 0.272, 0, 0.769, 0.686, 0.534, 0, 0.189, 0.168, 0.131, 0, 0,
    0, 0, 1,
  ]),
  vivid: controls(1.4, contrast(0.06), 0, UNIT_SCALE),
  warm: controls(1, 1, 0, [1.08, 1, 0.86]),
  cool: controls(1, 1, 0, [0.88, 1, 1.1]),
  fade: controls(0.7, contrast(-0.15), 0, UNIT_SCALE),
  goldenNight: grade('goldenNight'),
  highSaturation: grade('highSaturation'),
  tealOrange: grade('tealOrange'),
  lasVegas: grade('lasVegas'),
  orangeGreen: grade('orangeGreen'),
  goodNight: grade('goodNight'),
}

export const filterMatrix = (filter: EngineFilter) =>
  PRESETS[filter.kind].map(
    (coefficient, index) =>
      IDENTITY[index]! + (coefficient - IDENTITY[index]!) * filter.intensity
  )

export const adjustmentMatrix = (adjust: Adjustments) =>
  controls(
    1 + adjust.saturation,
    1 + adjust.contrast * 0.5,
    adjust.brightness * 0.25,
    [
      1 + adjust.temperature * 0.1,
      1 - adjust.tint * 0.1,
      1 - adjust.temperature * 0.1,
    ],
    2 ** adjust.exposure,
    adjust.fade
  )

export const composeColor = (
  output: Float32Array,
  after: Float32Array,
  before: Float32Array
) => {
  for (let column = 0; column < 16; column += 4) {
    for (const row of CHANNELS) {
      output[column + row] =
        after[row]! * before[column]! +
        after[4 + row]! * before[column + 1]! +
        after[8 + row]! * before[column + 2]! +
        after[12 + row]! * before[column + 3]!
    }
  }
}
