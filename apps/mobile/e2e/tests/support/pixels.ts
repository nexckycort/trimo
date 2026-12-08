import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'

export const pixelDifference = (
  first: string,
  second: string,
  band = { top: 0, bottom: 1 }
) => {
  const a = PNG.sync.read(readFileSync(first))
  const b = PNG.sync.read(readFileSync(second))
  const width = Math.min(a.width, b.width)
  const top = Math.round(Math.min(a.height, b.height) * band.top)
  const height = Math.round(Math.min(a.height, b.height) * band.bottom) - top
  const total = Array.from({ length: width * height }, (_, index) => {
    const x = index % width
    const y = top + Math.floor(index / width)
    return [0, 1, 2].reduce(
      (sum, c) => sum + Math.abs(channel(a, x, y, c) - channel(b, x, y, c)),
      0
    )
  }).reduce((sum, value) => sum + value, 0)
  return total / (width * height * 3 * 255)
}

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

export const whiteShare = (
  file: string,
  area: { x: number; y: number; width: number; height: number }
) => {
  const png = PNG.sync.read(readFileSync(file))
  return (
    Array.from({ length: area.width * area.height }, (_, index) =>
      [0, 1, 2].every(
        (c) =>
          channel(
            png,
            area.x + (index % area.width),
            area.y + Math.floor(index / area.width),
            c
          ) > 245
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
