import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { GRAPHIC_SIZE, type GraphicShape } from '@trimo/core'
import wasmFile from './graphics.wasm' with { type: 'file' }

const KINDS = { rect: 1, ellipse: 2, ring: 3, polygon: 4, polyline: 5 } as const

const load = async () => {
  const bytes = await readFile(
    fileURLToPath(new URL(wasmFile, import.meta.url))
  )
  const { instance } = await WebAssembly.instantiate(bytes, {})
  const memory = instance.exports.memory
  if (!(memory instanceof WebAssembly.Memory))
    throw new Error('The graphics module has no memory')
  const call = (name: string, ...args: number[]): number => {
    const run = instance.exports[name]
    if (typeof run !== 'function')
      throw new Error(`The graphics module has no ${name}`)
    return Number(run(...args)) >>> 0
  }
  return { memory, call }
}

let graphics: ReturnType<typeof load> | undefined

export const encodeShapes = (shapes: readonly GraphicShape[]) =>
  shapes.flatMap((shape): number[] => {
    const rgb = Number.parseInt(shape.color.slice(1), 16)
    const head = [KINDS[shape.kind], rgb >> 16, (rgb >> 8) & 255, rgb & 255]
    if (shape.kind === 'rect')
      return [
        ...head,
        shape.x,
        shape.y,
        shape.width,
        shape.height,
        shape.radius,
      ]
    if (shape.kind === 'ellipse')
      return [...head, shape.cx, shape.cy, shape.rx, shape.ry]
    if (shape.kind === 'ring')
      return [...head, shape.cx, shape.cy, shape.rx, shape.ry, shape.width]
    const points = shape.points.flatMap((point) => [point.x, point.y])
    return shape.kind === 'polygon'
      ? [...head, shape.points.length, ...points]
      : [...head, shape.width, shape.points.length, ...points]
  })

export const rasterizeShapes = async (shapes: readonly GraphicShape[]) => {
  graphics ??= load()
  const { memory, call } = await graphics
  const input = Float64Array.from(encodeShapes(shapes))
  const pointer = call('graphics_alloc', input.length)
  new Float64Array(memory.buffer, pointer, input.length).set(input)
  const block = call(
    'graphics_render',
    pointer,
    input.length,
    GRAPHIC_SIZE,
    GRAPHIC_SIZE
  )
  call('graphics_free_input', pointer, input.length)
  if (block === 0) throw new Error('The vector shapes could not be rendered')
  const length = new DataView(memory.buffer).getUint32(block, true)
  const png = new Uint8Array(memory.buffer, block + 4, length).slice()
  call('graphics_free', block, length + 4)
  return png
}
