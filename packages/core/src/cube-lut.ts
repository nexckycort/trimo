import { MAX_LUT_SIZE } from './look-schema.ts'

export type CubeLut = {
  title: string | null
  size: number
  values: Float32Array
}

export type ParsedCube = { _tag: 'Ok'; lut: CubeLut } | { _tag: 'Invalid' }

export const STORED_LUT_SIZE = 33

export const MAX_CUBE_BYTES = 16 * 1024 * 1024

const INVALID: ParsedCube = { _tag: 'Invalid' }

export const parseCube = (text: string): ParsedCube => {
  if (text.length > MAX_CUBE_BYTES) return INVALID
  const header = { title: null as string | null, size: 0 }
  const lines = text.split(/\r?\n/)
  const firstData = lines.findIndex((line) => /^\s*[-+.\d]/.test(line))
  if (firstData < 0) return INVALID
  const headerValid = lines
    .slice(0, firstData)
    .every((line) => readHeaderLine(line.trim(), header))
  const size = header.size
  if (!headerValid || size < 2 || size > MAX_LUT_SIZE) return INVALID
  const values = new Float32Array(size * size * size * 3)
  const count = lines.slice(firstData).reduce((index, raw) => {
    if (index < 0) return index
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) return index
    const parts = line.split(/\s+/)
    if (parts.length !== 3 || index >= values.length) return -1
    const rgb = parts.map(Number)
    if (!rgb.every(Number.isFinite)) return -1
    values.set(rgb.map(clampUnit), index)
    return index + 3
  }, 0)
  if (count !== values.length) return INVALID
  return { _tag: 'Ok', lut: { title: header.title, size, values } }
}

export const resampleCube = (lut: CubeLut, size: number): CubeLut => {
  if (size === lut.size) return lut
  const scale = (lut.size - 1) / (size - 1)
  const axes = Array.from({ length: size }, (_, index) => {
    const position = index * scale
    const low = Math.min(Math.floor(position), lut.size - 2)
    return { low, t: position - low }
  })
  const values = new Float32Array(size * size * size * 3)
  axes.forEach((b, bi) =>
    axes.forEach((g, gi) =>
      axes.forEach((r, ri) => {
        const out = ((bi * size + gi) * size + ri) * 3
        for (let channel = 0; channel < 3; channel++) {
          const corner = (dr: number, dg: number, db: number) =>
            lut.values[
              (((b.low + db) * lut.size + g.low + dg) * lut.size + r.low + dr) *
                3 +
                channel
            ] ?? 0
          const near = mix(
            mix(corner(0, 0, 0), corner(1, 0, 0), r.t),
            mix(corner(0, 1, 0), corner(1, 1, 0), r.t),
            g.t
          )
          const far = mix(
            mix(corner(0, 0, 1), corner(1, 0, 1), r.t),
            mix(corner(0, 1, 1), corner(1, 1, 1), r.t),
            g.t
          )
          values[out + channel] = mix(near, far, b.t)
        }
      })
    )
  )
  return { title: lut.title, size, values }
}

export const formatCube = (lut: CubeLut) =>
  [
    `LUT_3D_SIZE ${lut.size}`,
    ...Array.from({ length: lut.size ** 3 }, (_, index) =>
      Array.from(lut.values.subarray(index * 3, index * 3 + 3), (value) =>
        value.toFixed(5)
      ).join(' ')
    ),
    '',
  ].join('\n')

const readHeaderLine = (
  line: string,
  header: { title: string | null; size: number }
) => {
  if (line === '' || line.startsWith('#')) return true
  const [keyword, ...args] = line.split(/\s+/)
  if (keyword === 'TITLE') {
    const title = /^TITLE\s+"(.*)"$/.exec(line)?.[1]?.trim()
    header.title = title ? title : null
    return title !== undefined
  }
  if (keyword === 'LUT_3D_SIZE') {
    header.size = args.length === 1 ? Number(args[0]) : Number.NaN
    return Number.isInteger(header.size)
  }
  if (keyword === 'LUT_1D_SIZE') return false
  if (keyword === 'DOMAIN_MIN') return isTriple(args, 0)
  if (keyword === 'DOMAIN_MAX') return isTriple(args, 1)
  if (keyword === 'LUT_3D_INPUT_RANGE')
    return args.length === 2 && Number(args[0]) === 0 && Number(args[1]) === 1
  return /^[A-Z][A-Z0-9_]*$/.test(keyword ?? '')
}

const isTriple = (args: readonly string[], expected: number) =>
  args.length === 3 && args.every((arg) => Number(arg) === expected)

const clampUnit = (value: number) => Math.min(1, Math.max(0, value))

const mix = (a: number, b: number, t: number) => a + (b - a) * t
