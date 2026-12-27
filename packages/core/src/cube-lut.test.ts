import { describe, expect, test } from 'bun:test'
import { formatCube, parseCube, resampleCube } from './cube-lut.ts'

const identityRows = (size: number) =>
  Array.from({ length: size ** 3 }, (_, index) =>
    [
      index % size,
      Math.floor(index / size) % size,
      Math.floor(index / size ** 2),
    ]
      .map((step) => (step / (size - 1)).toFixed(6))
      .join(' ')
  )

const cube = (size: number, header: string[] = []) =>
  [...header, `LUT_3D_SIZE ${size}`, ...identityRows(size)].join('\n')

const parsed = (text: string) => {
  const result = parseCube(text)
  if (result._tag !== 'Ok') throw new Error('expected a valid cube')
  return result.lut
}

describe('parseCube', () => {
  test('reads the size, title and values with red changing fastest', () => {
    const lut = parsed(cube(2, ['# made by hand', 'TITLE "Identity"']))

    expect(lut.size).toBe(2)
    expect(lut.title).toBe('Identity')
    expect(Array.from(lut.values.subarray(0, 6))).toEqual([0, 0, 0, 1, 0, 0])
  })

  test('accepts the default domain, CRLF line ends and blank lines', () => {
    const text = cube(3, ['DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1.0 1.0 1.0', ''])

    expect(parsed(text.replaceAll('\n', '\r\n')).size).toBe(3)
  })

  test('clamps values to 0..1', () => {
    const text = cube(2).replace('1.000000 1.000000 1.000000', '1.2 1 -0.1')

    expect(Array.from(parsed(text).values.subarray(21))).toEqual([1, 1, 0])
  })

  test('rejects missing or extra rows', () => {
    const rows = cube(2).split('\n')

    expect(parseCube(rows.slice(0, -1).join('\n'))._tag).toBe('Invalid')
    expect(parseCube([...rows, '0 0 0'].join('\n'))._tag).toBe('Invalid')
  })

  test('rejects sizes above 65, 1D LUTs and custom domains', () => {
    expect(parseCube('LUT_3D_SIZE 66\n' + '0 0 0\n'.repeat(66 ** 3))._tag).toBe(
      'Invalid'
    )
    expect(parseCube(cube(2, ['LUT_1D_SIZE 2']))._tag).toBe('Invalid')
    expect(parseCube(cube(2, ['DOMAIN_MAX 2 2 2']))._tag).toBe('Invalid')
    expect(parseCube('0 0 0')._tag).toBe('Invalid')
  })

  test('rejects rows that are not three numbers', () => {
    const text = cube(2).replace('0.000000 0.000000 0.000000', '0 0 x')

    expect(parseCube(text)._tag).toBe('Invalid')
    expect(
      parseCube(cube(2).replace('0.000000 0.000000 0.000000', '0 0'))._tag
    ).toBe('Invalid')
  })

  test('rejects text that is not a cube file', () => {
    expect(parseCube('<html>hello</html>')._tag).toBe('Invalid')
  })
})

describe('resampleCube', () => {
  test.each([2, 5])(
    'keeps an identity LUT of size %i an identity at another size',
    (size) => {
      const lut = resampleCube(parsed(cube(size)), 3)

      expect(lut.size).toBe(3)
      expect(
        Array.from(lut.values, (value) => Math.round(value * 1000) / 1000)
      ).toEqual(Array.from(parsed(cube(3)).values))
    }
  )

  test('returns the same LUT at its own size', () => {
    const lut = parsed(cube(2))

    expect(resampleCube(lut, 2)).toBe(lut)
  })
})

describe('formatCube', () => {
  test('writes a file that parses back to the same values', () => {
    const lut = parsed(cube(3, ['TITLE "x"']))
    const again = parsed(formatCube(lut))

    expect(again.size).toBe(3)
    expect(Array.from(again.values)).toEqual(Array.from(lut.values))
  })
})
