import { readFileSync } from 'node:fs'
import { expect, type Locator } from 'e2e'
import { PNG } from 'pngjs'

export const pixelDifference = (first: string, second: string) => {
  const a = PNG.sync.read(readFileSync(first))
  const b = PNG.sync.read(readFileSync(second))
  const width = Math.min(a.width, b.width)
  const height = Math.min(a.height, b.height)
  const total = Array.from({ length: width * height }, (_, index) => {
    const x = index % width
    const y = Math.floor(index / width)
    return [0, 1, 2].reduce(
      (sum, c) => sum + Math.abs(channel(a, x, y, c) - channel(b, x, y, c)),
      0
    )
  }).reduce((sum, value) => sum + value, 0)
  return total / (width * height * 3 * 255)
}

export const pictureDifference = (
  reference: string,
  shown: string,
  band = { top: 0, bottom: 1 }
) => {
  const a = PNG.sync.read(readFileSync(reference))
  const b = PNG.sync.read(readFileSync(shown))
  const width = Math.min(a.width, b.width)
  const top = Math.round(Math.min(a.height, b.height) * band.top)
  const height = Math.round(Math.min(a.height, b.height) * band.bottom) - top
  const pixels = Array.from({ length: width * height }, (_, index) => {
    const x = index % width
    const y = top + Math.floor(index / width)
    return {
      wanted: [0, 1, 2].map((c) => channel(a, x, y, c)),
      input: [...[0, 1, 2].map((c) => channel(b, x, y, c)), 255],
    }
  })
  const gram = AFFINE.map((i) =>
    AFFINE.map(
      (j) =>
        pixels.reduce(
          (sum, pixel) => sum + pixel.input[i]! * pixel.input[j]!,
          0
        ) + (i === j ? RIDGE : 0)
    )
  )
  const colorMap = [0, 1, 2].map((c) =>
    solve(
      gram,
      AFFINE.map((i) =>
        pixels.reduce(
          (sum, pixel) => sum + pixel.input[i]! * pixel.wanted[c]!,
          0
        )
      )
    )
  )
  const residual = pixels.reduce(
    (sum, pixel) =>
      sum +
      colorMap.reduce(
        (error, weights, c) =>
          error +
          Math.abs(
            weights.reduce((value, w, i) => value + w * pixel.input[i]!, 0) -
              pixel.wanted[c]!
          ),
        0
      ),
    0
  )
  return residual / (pixels.length * 3 * 255)
}

const AFFINE = [0, 1, 2, 3]
const RIDGE = 1

const solve = (matrix: number[][], vector: number[]) =>
  matrix.map(
    (_, column) =>
      determinant(
        matrix.map((row, r) =>
          row.map((value, c) => (c === column ? vector[r]! : value))
        )
      ) / determinant(matrix)
  )

const determinant = (matrix: number[][]): number =>
  matrix.length === 1
    ? matrix[0]![0]!
    : matrix[0]!.reduce(
        (sum, value, column) =>
          sum +
          (column % 2 === 0 ? 1 : -1) *
            value *
            determinant(
              matrix.slice(1).map((row) => row.filter((_, c) => c !== column))
            ),
        0
      )

const channel = (png: PNG, x: number, y: number, c: number) =>
  png.data[(y * png.width + x) * 4 + c]!

export const inkInBand = (file: string, rows: number) => {
  const png = PNG.sync.read(readFileSync(file))
  const height = Math.min(rows, png.height)
  return (
    Array.from({ length: png.width * height }, (_, index) =>
      [0, 1, 2].some(
        (c) =>
          Math.abs(
            channel(png, index % png.width, Math.floor(index / png.width), c) -
              channel(png, 0, 0, c)
          ) > 40
      )
    ).filter(Boolean).length /
    (png.width * height)
  )
}

export const colorShare = (file: string) => {
  const png = PNG.sync.read(readFileSync(file))
  return (
    Array.from({ length: png.width * png.height }, (_, index) => {
      const rgb = [0, 1, 2].map((c) =>
        channel(png, index % png.width, Math.floor(index / png.width), c)
      )
      return Math.max(...rgb) - Math.min(...rgb) > 80
    }).filter(Boolean).length /
    (png.width * png.height)
  )
}

export const yellowShare = (file: string) => {
  const { width, height } = PNG.sync.read(readFileSync(file))
  return pixelShare(
    file,
    { x: 0, y: 0, width, height },
    ([red, green, blue]) => red! > 220 && green! > 180 && blue! < 80
  )
}

type Area = { x: number; y: number; width: number; height: number }

export const whiteShare = (file: string, area: Area) =>
  pixelShare(file, area, (rgb) => rgb.every((value) => value > 245))

export const shadedShare = (file: string, area: Area) =>
  pixelShare(
    file,
    area,
    ([, green, blue]) => green! > 40 && green! < 160 && blue! > 40
  )

const pixelShare = (
  file: string,
  area: Area,
  matches: (rgb: number[]) => boolean
) => {
  const png = PNG.sync.read(readFileSync(file))
  return (
    Array.from({ length: area.width * area.height }, (_, index) =>
      matches(
        [0, 1, 2].map((c) =>
          channel(
            png,
            area.x + (index % area.width),
            area.y + Math.floor(index / area.width),
            c
          )
        )
      )
    ).filter(Boolean).length /
    (area.width * area.height)
  )
}

export const centerBrightness = (file: string) => {
  const png = PNG.sync.read(readFileSync(file))
  const width = Math.round(png.width / 2)
  const height = Math.round(png.height / 2)
  return (
    Array.from({ length: width * height }, (_, index) =>
      [0, 1, 2].reduce(
        (sum, c) =>
          sum +
          channel(
            png,
            Math.round(png.width / 4) + (index % width),
            Math.round(png.height / 4) + Math.floor(index / width),
            c
          ),
        0
      )
    ).reduce((sum, value) => sum + value, 0) /
    (width * height * 3)
  )
}

export const settled = async (
  preview: Locator,
  name: string,
  tolerance = 0
) => {
  const difference = expect.poll(async () =>
    pixelDifference(
      await preview.screenshot(`${name}-first`),
      await preview.screenshot(`${name}-second`)
    )
  )
  await (tolerance === 0
    ? difference.toBe(0)
    : difference.toBeLessThan(tolerance))
  return preview.screenshot(name)
}
