import type { Decoration } from '../decorations.ts'
import {
  ellipse,
  type Glyph,
  mirrored,
  moved,
  type Outline,
  type Point,
  polar,
  polygon,
  rect,
  rounded,
  sampled,
  star,
  stroke,
} from './outline.ts'

const MIDDLE: Point = [0.5, 0.5]

const around = (count: number, draw: (degrees: number) => Outline) =>
  Array.from({ length: count }, (_, index) => draw((index * 360) / count))

const turned = (outline: Outline, center: Point, degrees: number) => {
  const angle = (degrees * Math.PI) / 180
  return moved(outline, ([x, y]) => [
    center[0] +
      (x - center[0]) * Math.cos(angle) -
      (y - center[1]) * Math.sin(angle),
    center[1] +
      (x - center[0]) * Math.sin(angle) +
      (y - center[1]) * Math.cos(angle),
  ])
}

const sparkle = (): Outline =>
  [0, 90, 180, 270].flatMap((degrees) => {
    const [x, y] = polar(MIDDLE, 0.5, degrees - 90)
    const [cx, cy] = polar(MIDDLE, 0.1, degrees - 45)
    return [
      { x, y, curve: false },
      { x: cx, y: cy, curve: true },
    ]
  })

const heart = (): Outline => {
  const left = [
    { x: 0.5, y: 0.97, curve: false },
    { x: 0.03, y: 0.66, curve: true },
    { x: 0.01, y: 0.34, curve: false },
    { x: 0.01, y: 0.19, curve: true },
    { x: 0.09, y: 0.1, curve: true },
    { x: 0.27, y: 0.03, curve: true },
    { x: 0.43, y: 0.08, curve: true },
    { x: 0.5, y: 0.25, curve: false },
  ]
  return [...left, ...[...mirrored(left.slice(1, -1), 0.5)].reverse()]
}

const torn = (width: number): Outline => {
  const teeth = 8
  const edge = Array.from({ length: teeth + 1 }, (_, index): Point => [
    index % 2 === 0 ? 0 : 0.09,
    0.08 + (index / teeth) * 0.84,
  ])
  return polygon([
    ...edge.map(([x, y]): Point => [width - x, y]),
    ...[...edge].reverse(),
  ])
}

const arm = (degrees: number) => [
  turned(rect(0.47, 0.02, 0.06, 0.48, 0.02), MIDDLE, degrees),
  ...[-1, 1].flatMap((side) =>
    [0.12, 0.24].map((y) =>
      turned(
        stroke(
          [
            [0.5, y + 0.1],
            [0.5 + side * 0.05, y + 0.05],
            [0.5 + side * 0.1, y],
          ],
          0.05,
          false
        ),
        MIDDLE,
        degrees
      )
    )
  ),
]

const leaf = (): Outline =>
  [
    [0.74, 0.62],
    [0.6, 0.42],
    [0.56, 0.2],
    [0.42, 0.28],
    [0.3, 0.12],
    [0.2, 0.26],
    [0.02, 0.2],
    [0.12, 0.42],
    [0.04, 0.62],
    [0.24, 0.6],
    [0.32, 0.8],
    [0.48, 0.66],
  ].map(([x, y], index) => ({
    x: x!,
    y: y!,
    curve: index % 2 === 1,
  }))

const clipPath: readonly Point[] = [
  [0.3, 0.3],
  [0.3, 0.68],
  [0.3, 0.76],
  [0.21, 0.78],
  [0.13, 0.76],
  [0.13, 0.68],
  [0.13, 0.2],
  [0.13, 0.08],
  [0.21, 0.05],
  [0.21, 0.05],
  [0.37, 0.08],
  [0.37, 0.2],
  [0.37, 0.8],
  [0.36, 0.94],
  [0.21, 0.95],
  [0.05, 0.94],
  [0.05, 0.8],
  [0.05, 0.36],
]

const bracket = (): Outline =>
  polygon([
    [0, 0],
    [0.32, 0],
    [0.32, 0.09],
    [0.11, 0.09],
    [0.11, 0.91],
    [0.32, 0.91],
    [0.32, 1],
    [0, 1],
  ])

const flipped = (outline: Outline) => moved(outline, ([x, y]) => [x, 1 - y])

const viewfinder = (): Outline[] => {
  const topLeft = polygon([
    [0, 0],
    [0.32, 0],
    [0.32, 0.05],
    [0.05, 0.05],
    [0.05, 0.32],
    [0, 0.32],
  ])
  const topRight = mirrored(topLeft, 0.85)
  return [topLeft, topRight, flipped(topLeft), flipped(topRight)]
}

const scallop = (count: number, outer: number, inner: number) => [
  ellipse(MIDDLE, inner),
  ...around(count, (degrees) =>
    ellipse(polar(MIDDLE, inner, degrees), outer - inner)
  ),
]

const spark = (from: number, to: number, degrees: number): Outline =>
  stroke(
    [from, (from + to) / 2, to].map((radius) => polar(MIDDLE, radius, degrees)),
    (t) => 0.008 + t * 0.022
  )

const quoteMark = (x: number): Outline => [
  { x: x + 0.42, y: 0.1, curve: false },
  { x: x + 0.02, y: 0.24, curve: true },
  { x, y: 0.66, curve: false },
  { x, y: 0.92, curve: true },
  { x: x + 0.24, y: 0.92, curve: false },
  { x: x + 0.48, y: 0.92, curve: true },
  { x: x + 0.48, y: 0.68, curve: false },
  { x: x + 0.46, y: 0.46, curve: true },
  { x: x + 0.24, y: 0.47, curve: false },
  { x: x + 0.24, y: 0.3, curve: true },
  { x: x + 0.46, y: 0.2, curve: false },
]

export const DECORATION_GLYPHS: Record<Decoration, Glyph> = {
  sparkle: { solid: [sparkle()] },
  star: { solid: [rounded(star([0.5, 0.53], 5, 0.52, 0.23), 0.035)] },
  heart: { solid: [heart()] },
  burst: { solid: [polygon(star(MIDDLE, 14, 0.5, 0.39))] },
  dot: { solid: [ellipse(MIDDLE, 0.5)] },
  ring: { solid: [ellipse(MIDDLE, 0.5)], holes: [ellipse(MIDDLE, 0.41)] },
  underline: {
    solid: [
      stroke(
        sampled(14, (t) => [
          0.2 + t * 5.6,
          0.62 - Math.sin(t * Math.PI) * 0.34 + t * 0.08,
        ]),
        (t) => 0.1 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.26
      ),
    ],
  },
  wave: {
    solid: [
      stroke(
        sampled(42, (t) => [
          0.15 + t * 5.7,
          0.5 + Math.sin(t * Math.PI * 9) * 0.28,
        ]),
        0.2
      ),
    ],
  },
  line: { solid: [rect(0, 0, 12, 1, 0.5)] },
  bracketLeft: { solid: [bracket()] },
  bracketRight: { solid: [mirrored(bracket(), 0.16)] },
  viewfinder: { solid: viewfinder() },
  tape: { solid: [torn(3.2)] },
  note: {
    solid: [
      polygon([
        [0, 0],
        [1.3, 0],
        [1.3, 0.8],
        [1.1, 1],
        [0, 1],
      ]),
    ],
    holes: [
      polygon([
        [1.07, 0.985],
        [1.085, 0.785],
        [1.285, 0.77],
        [1.265, 0.79],
        [1.105, 0.805],
        [1.09, 0.965],
      ]),
    ],
  },
  clip: { solid: [stroke(clipPath, 0.05)] },
  arrow: {
    solid: [
      stroke(
        sampled(10, (t) => [
          0.08 + t * 0.98,
          0.91 - Math.sin(t * Math.PI * 0.62) * 0.62,
        ]),
        (t) => 0.06 + t * 0.05
      ),
      stroke(
        [
          [0.75, 0.42],
          [1.09, 0.34],
          [0.92, 0.04],
        ],
        0.11,
        false
      ),
    ],
  },
  snowflake: {
    solid: around(6, (degrees) => arm(degrees)[0]!).concat(
      ...[0, 60, 120, 180, 240, 300].map((degrees) => arm(degrees).slice(1))
    ),
  },
  tree: {
    solid: [
      rounded(
        [
          [0.4, 0],
          [0.6, 0.3],
          [0.5, 0.3],
          [0.7, 0.58],
          [0.58, 0.58],
          [0.8, 0.88],
          [0, 0.88],
          [0.22, 0.58],
          [0.1, 0.58],
          [0.3, 0.3],
          [0.2, 0.3],
        ],
        0.02
      ),
      rect(0.33, 0.86, 0.14, 0.14),
    ],
  },
  holly: {
    solid: [
      leaf(),
      mirrored(leaf(), 0.75),
      ellipse([0.67, 0.78], 0.1),
      ellipse([0.86, 0.76], 0.1),
      ellipse([0.76, 0.9], 0.1),
    ],
  },
  bell: {
    solid: [
      ellipse([0.46, 0.08], 0.08),
      ellipse([0.46, 0.9], 0.1),
      [
        { x: 0.46, y: 0.08, curve: false },
        { x: 0.76, y: 0.08, curve: true },
        { x: 0.77, y: 0.42, curve: false },
        { x: 0.78, y: 0.66, curve: true },
        { x: 0.92, y: 0.74, curve: false },
        { x: 0.92, y: 0.83, curve: false },
        { x: 0, y: 0.83, curve: false },
        { x: 0, y: 0.74, curve: false },
        { x: 0.14, y: 0.66, curve: true },
        { x: 0.15, y: 0.42, curve: false },
        { x: 0.16, y: 0.08, curve: true },
      ],
    ],
  },
  gift: {
    solid: [
      rect(0.07, 0.47, 0.38, 0.53),
      rect(0.55, 0.47, 0.38, 0.53),
      rect(0, 0.26, 0.45, 0.17),
      rect(0.55, 0.26, 0.45, 0.17),
      stroke(
        [
          [0.5, 0.25],
          [0.34, 0.22],
          [0.2, 0.12],
          [0.28, 0.03],
          [0.42, 0.08],
          [0.5, 0.25],
        ],
        0.055
      ),
      stroke(
        [
          [0.5, 0.25],
          [0.66, 0.22],
          [0.8, 0.12],
          [0.72, 0.03],
          [0.58, 0.08],
          [0.5, 0.25],
        ],
        0.055
      ),
    ],
  },
  bauble: {
    solid: [
      ellipse([0.39, 0.61], 0.39),
      rect(0.29, 0.12, 0.2, 0.13, 0.02),
      ellipse([0.39, 0.09], 0.09),
    ],
    holes: [
      ellipse([0.39, 0.08], 0.045),
      stroke(
        sampled(8, (t) => [0.12 + t * 0.2, 0.62 - Math.sin(t * 1.4) * 0.25]),
        0.05
      ),
    ],
  },
  bubble: {
    solid: [
      rect(0, 0, 1.5, 0.78, 0.26),
      polygon([
        [0.28, 0.7],
        [0.62, 0.7],
        [0.24, 1],
      ]),
    ],
  },
  ribbon: {
    solid: [
      polygon([
        [0, 0],
        [4.4, 0],
        [4.12, 0.5],
        [4.4, 1],
        [0, 1],
        [0.28, 0.5],
      ]),
    ],
  },
  quote: { solid: [quoteMark(0.06), quoteMark(0.66)] },
  rays: {
    solid: [
      stroke(
        [
          [0.7, 0.62],
          [0.7, 0.35],
          [0.7, 0.08],
        ],
        (t) => 0.09 + t * 0.05
      ),
      stroke(
        [
          [0.44, 0.74],
          [0.28, 0.52],
          [0.12, 0.32],
        ],
        (t) => 0.09 + t * 0.05
      ),
      stroke(
        [
          [0.96, 0.74],
          [1.12, 0.52],
          [1.28, 0.32],
        ],
        (t) => 0.09 + t * 0.05
      ),
    ],
  },
  loop: {
    solid: [
      stroke(
        sampled(40, (t) => {
          const angle = -2 + t * Math.PI * 2.24
          const grow = 0.92 + t * 0.08
          return [
            1.3 + Math.cos(angle) * 1.22 * grow,
            0.5 + Math.sin(angle) * 0.44 * (1.06 - t * 0.1),
          ]
        }),
        (t) => 0.03 + Math.sin(t * Math.PI) * 0.035
      ),
    ],
  },
  brush: {
    solid: [
      polygon([
        [0.12, 0.2],
        [0.9, 0.1],
        [2.2, 0.06],
        [3.5, 0.02],
        [4.12, 0.06],
        [3.96, 0.16],
        [4.2, 0.24],
        [3.98, 0.38],
        [4.16, 0.52],
        [3.94, 0.62],
        [4.08, 0.78],
        [3.4, 0.86],
        [2.1, 0.92],
        [0.8, 0.98],
        [0.16, 0.96],
        [0.26, 0.84],
        [0.02, 0.74],
        [0.22, 0.6],
        [0, 0.46],
        [0.2, 0.34],
      ]),
    ],
  },
  flower: {
    solid: around(5, (degrees) =>
      ellipse(polar(MIDDLE, 0.27, degrees - 90), 0.225)
    ),
  },
  sun: {
    solid: [
      ellipse(MIDDLE, 0.25),
      ...around(10, (degrees) =>
        stroke(
          [
            polar(MIDDLE, 0.34, degrees),
            polar(MIDDLE, 0.4, degrees),
            polar(MIDDLE, 0.46, degrees),
          ],
          0.07
        )
      ),
    ],
  },
  moon: {
    solid: [
      [
        ...sampled(11, (t) => polar([0.5, 0.5], 0.5, -62 - t * 236)).map(
          ([x, y]) => ({ x, y, curve: true })
        ),
        ...sampled(7, (t) => polar([0.72, 0.5], 0.42, 104 + t * 152)).map(
          ([x, y]) => ({ x, y, curve: true })
        ),
      ],
    ],
  },
  bolt: {
    solid: [
      polygon([
        [0.36, 0],
        [0, 0.56],
        [0.27, 0.56],
        [0.18, 1],
        [0.62, 0.4],
        [0.34, 0.4],
        [0.5, 0],
      ]),
    ],
  },
  ticket: {
    solid: [rect(0, 0, 2.4, 1, 0.08)],
    holes: [
      polygon(sampled(9, (t) => polar([0, 0.5], 0.14, -90 + t * 180))),
      polygon(sampled(9, (t) => polar([2.4, 0.5], 0.14, 90 + t * 180))),
      ...[0.14, 0.34, 0.54, 0.74].map((y) => rect(1.86, y, 0.03, 0.12)),
    ],
  },
  plus: {
    solid: [rect(0.4, 0, 0.2, 1, 0.06), rect(0, 0.4, 1, 0.2, 0.06)],
  },
  card: { solid: [rect(0, 0, 1.6, 1, 0.09)] },
  scallop: { solid: scallop(14, 0.5, 0.42) },
  firework: {
    solid: [
      ...around(16, (degrees) => spark(0.17, 0.42, degrees)),
      ...around(16, (degrees) => ellipse(polar(MIDDLE, 0.47, degrees), 0.022)),
      ...around(16, (degrees) => spark(0.1, 0.27, degrees + 11.25)),
      ...around(16, (degrees) =>
        ellipse(polar(MIDDLE, 0.32, degrees + 11.25), 0.014)
      ),
    ],
  },
}
