import { readFileSync } from 'node:fs'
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

const channel = (png: PNG, x: number, y: number, c: number) =>
  png.data[(y * png.width + x) * 4 + c]!
