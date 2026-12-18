import { expect, test } from 'bun:test'
import { formatCube, parseCube } from './cube-lut.ts'
import {
  emptyHslRecipe,
  gradeHsl,
  hslCube,
  NEUTRAL_HSL_MIX,
  HSL_PRESETS,
  readHslRecipe,
  hslRecipeHeader,
} from './hsl.ts'

test('HSL preserves all neutral grays and is an identity when empty', () => {
  for (const value of [0, 0.25, 0.5, 0.95, 1])
    expect(gradeHsl(HSL_PRESETS.coast, value, value, value)).toEqual([
      value,
      value,
      value,
    ])
  const cube = hslCube(emptyHslRecipe())
  const size = cube.size
  expect(
    cube.values.every((value, index) => {
      const n = Math.floor(index / 3)
      return (
        Math.abs(
          value - (Math.floor(n / size ** (index % 3)) % size) / (size - 1)
        ) < 1e-6
      )
    })
  ).toBe(true)
})

test('red wraps across zero degrees and leaves opposite colors untouched', () => {
  const recipe = { ...emptyHslRecipe(), red: { ...NEUTRAL_HSL_MIX, hue: 60 } }
  expect(gradeHsl(recipe, 1, 0, 0)).toEqual([1, 1, 0])
  expect(gradeHsl(recipe, 0, 1, 1)).toEqual([0, 1, 1])
  expect(gradeHsl(recipe, 1, 0, 0.001)[1]).toBeCloseTo(1, 2)
  expect(gradeHsl(recipe, 1, 0.001, 0)[1]).toBeCloseTo(1, 2)
  expect(gradeHsl(HSL_PRESETS.monoRed, 1, 0, 0)).toEqual([1, 0, 0])
  expect(gradeHsl(HSL_PRESETS.monoRed, 0, 1, 0)).toEqual([0.5, 0.5, 0.5])
})

test('recipe comments round trip through a normal cube file; invalid input is ignored', () => {
  const header = hslRecipeHeader(HSL_PRESETS.sunset)
  const text = header + '\n' + formatCube(hslCube(HSL_PRESETS.sunset))
  expect(readHslRecipe(text.slice(0, 512))).toEqual(HSL_PRESETS.sunset)
  expect(parseCube(text)._tag).toBe('Ok')
  expect(readHslRecipe('LUT_3D_SIZE 33')).toBeNull()
  expect(readHslRecipe(header + ' 0')).toBeNull()
  expect(readHslRecipe(header.replace('12', '-61'))).toBeNull()
  expect(readHslRecipe(header.replace('12', 'NaN'))).toBeNull()
  expect(readHslRecipe(header.replace('TRIMO-HSL-1', 'TRIMO-HSL-2'))).toBeNull()
})

test('HSL stays within display range even with extreme changes', () => {
  const cube = hslCube({
    ...HSL_PRESETS.coast,
    purple: { hue: -60, saturation: 100, lightness: -100 },
    red: { hue: 60, saturation: 100, lightness: 100 },
  })
  expect(cube.values.every((n) => n >= 0 && n <= 1)).toBe(true)
})
