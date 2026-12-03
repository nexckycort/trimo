import path from 'node:path'
import { parseFont, textContours } from './font.ts'
import {
  circle,
  type Color,
  type Contour,
  hole,
  type Layer,
  render,
  roundRect,
  solid,
  star,
} from './raster.ts'

const root = path.resolve(import.meta.dir, '../..')
const font = parseFont(
  await Bun.file(
    path.join(root, 'apps/mobile/modules/trimo-engine/fonts/Anton-Regular.ttf')
  ).arrayBuffer()
)

const WHITE: Color = [1, 1, 1]
const INK: Color = [0.07, 0.07, 0.09]
const RED: Color = [1, 0.23, 0.36]
const YELLOW: Color = [1, 0.84, 0.04]
const BLUE: Color = [0.09, 0.47, 0.95]
const BORDER = { width: 14, color: WHITE }

const heart = (cx: number, cy: number, size: number): Contour =>
  Array.from({ length: 160 }, (_, i) => {
    const t = (i / 160) * Math.PI * 2
    return [
      cx + size * 16 * Math.sin(t) ** 3,
      cy -
        size *
          (13 * Math.cos(t) -
            5 * Math.cos(2 * t) -
            2 * Math.cos(3 * t) -
            Math.cos(4 * t)),
    ]
  })

const arc = (cx: number, cy: number, r: number, from: number, to: number) =>
  Array.from({ length: 65 }, (_, i): [number, number] => {
    const a = from + ((to - from) * i) / 64
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)]
  })

const curvedArrow = (): Contour[] => {
  const [cx, cy, r, w] = [256, 370, 170, 46]
  const [from, to] = [(165 * Math.PI) / 180, (30 * Math.PI) / 180]
  const band = [
    ...arc(cx, cy, r + w / 2, from, to),
    ...arc(cx, cy, r - w / 2, to, from),
  ]
  const [ex, ey] = [cx + r * Math.cos(to), cy - r * Math.sin(to)]
  const [tx, ty] = [Math.sin(to), Math.cos(to)]
  const [nx, ny] = [-ty, tx]
  const head: Contour = [
    [ex + tx * 90, ey + ty * 90],
    [ex + nx * 70, ey + ny * 70],
    [ex - nx * 70, ey - ny * 70],
  ]
  return [solid(band), solid(head)]
}

const badge = (
  text: string,
  fill: Color,
  width: number,
  height: number
): Layer[] => [
  {
    contours: [
      solid(roundRect(20, 20, width - 40, height - 40, (height - 40) / 2)),
    ],
    fill,
    outline: BORDER,
  },
  {
    contours: textContours(font, text, width / 2, height / 2 + 34, 68, 6),
    fill: WHITE,
  },
]

const stickers: {
  name: string
  width: number
  height: number
  layers: Layer[]
}[] = [
  {
    name: 'heart',
    width: 512,
    height: 512,
    layers: [
      { contours: [solid(heart(256, 230, 12))], fill: RED, outline: BORDER },
    ],
  },
  {
    name: 'star',
    width: 512,
    height: 512,
    layers: [
      {
        contours: [solid(star(256, 270, 220, 95, 5))],
        fill: YELLOW,
        outline: BORDER,
      },
    ],
  },
  {
    name: 'sparkles',
    width: 512,
    height: 512,
    layers: [
      {
        contours: [
          solid(star(220, 280, 180, 42, 4)),
          solid(star(400, 120, 90, 22, 4)),
          solid(star(410, 400, 70, 17, 4)),
        ],
        fill: YELLOW,
        outline: BORDER,
      },
    ],
  },
  {
    name: 'arrow',
    width: 512,
    height: 512,
    layers: [
      {
        contours: [
          solid([
            [40, 210],
            [300, 210],
            [300, 110],
            [470, 256],
            [300, 402],
            [300, 302],
            [40, 302],
          ]),
        ],
        fill: RED,
        outline: BORDER,
      },
    ],
  },
  {
    name: 'curved-arrow',
    width: 512,
    height: 512,
    layers: [{ contours: curvedArrow(), fill: RED, outline: BORDER }],
  },
  {
    name: 'circle',
    width: 512,
    height: 512,
    layers: [
      {
        contours: [solid(circle(256, 256, 220)), hole(circle(256, 256, 180))],
        fill: RED,
        outline: BORDER,
      },
    ],
  },
  {
    name: 'speech-bubble',
    width: 512,
    height: 512,
    layers: [
      {
        contours: [
          solid(roundRect(40, 70, 432, 290, 90)),
          solid([
            [140, 330],
            [250, 330],
            [110, 460],
          ]),
        ],
        fill: WHITE,
        outline: { width: 10, color: INK },
      },
    ],
  },
  {
    name: 'wow',
    width: 512,
    height: 512,
    layers: [
      {
        contours: [solid(star(256, 256, 240, 190, 16))],
        fill: YELLOW,
        outline: { width: 10, color: INK },
      },
      {
        contours: textContours(font, 'WOW', 256, 316, 120, 8),
        fill: RED,
        outline: { width: 6, color: INK },
      },
    ],
  },
  {
    name: 'subscribe',
    width: 640,
    height: 200,
    layers: badge('SUBSCRIBE', [0.93, 0.1, 0.12], 640, 200),
  },
  {
    name: 'like',
    width: 400,
    height: 200,
    layers: badge('LIKE', BLUE, 400, 200),
  },
]

const out = path.join(root, 'apps/mobile/assets/stickers')
await Promise.all(
  stickers.map((sticker) =>
    Bun.write(
      path.join(out, `${sticker.name}.png`),
      render(sticker.layers, sticker.width, sticker.height)
    )
  )
)
