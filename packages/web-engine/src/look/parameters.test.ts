import { expect, test } from 'bun:test'
import { engineMask, NEUTRAL_ADJUSTMENTS, parseCube } from '@trimo/core'
import { createFilterLane } from './filter-lane.ts'
import { cubeTexels } from './luts.ts'
import { lookParameters } from './parameters.ts'

test('Android grading matrix folds preset, brightness, contrast and channel scale in order', () => {
  const parameters = lookParameters(
    {
      filter: { kind: 'warm', intensity: 0.5 },
      adjust: {
        ...NEUTRAL_ADJUSTMENTS,
        brightness: 0.4,
        contrast: 0.5,
        temperature: -1,
        tint: 1,
      },
      lut: null,
      mask: null,
      width: 1920,
      height: 1080,
    },
    false
  )
  expect(parameters[0]).toBeCloseTo(1.04 * 1.25 * 0.9, 6)
  expect(parameters[5]).toBeCloseTo(1.25 * 0.9, 6)
  expect(parameters[10]).toBeCloseTo(0.93 * 1.25 * 1.1, 6)
  expect(parameters[12]).toBeCloseTo(0, 6)
  expect(parameters[23]).toBe(1)
})

test('exposure scales and fade lifts the grading matrix, the tone controls ride along', () => {
  const parameters = lookParameters(
    {
      filter: null,
      adjust: {
        ...NEUTRAL_ADJUSTMENTS,
        exposure: 1,
        fade: 1,
        shadows: 0.5,
        highlights: -0.25,
        sharpen: 0.75,
      },
      lut: null,
      mask: null,
      width: 1920,
      height: 1080,
    },
    false
  )
  expect(parameters[0]).toBeCloseTo(1.5, 6)
  expect(parameters[1]).toBeCloseTo(0, 6)
  expect(parameters[12]).toBeCloseTo(0.2, 6)
  expect(Array.from(parameters.slice(44, 48))).toEqual([0.5, -0.25, 0.75, 0])
})

test('chroma maps hex to CbCr and inverted masks retain zero feather', () => {
  const parameters = lookParameters(
    {
      adjust: NEUTRAL_ADJUSTMENTS,
      chroma: { color: '#ff0000', similarity: 0.1, smoothness: 0, spill: 0.2 },
      mask: engineMask(
        { shape: 'heart', invert: true, feather: 0 },
        { width: 1920, height: 1080 }
      ),
      width: 1920,
      height: 1080,
    },
    false
  )
  expect(parameters[16]).toBeCloseTo(0.399356, 6)
  expect(parameters[17]).toBeCloseTo(0.939216, 6)
  expect(parameters[19]).toBe(0)
  expect(parameters[22]).toBeCloseTo(0.2, 6)
  expect(Array.from(parameters.slice(24, 28))).toEqual([1920, 1080, -3, 0])
  expect(parameters[51]).toBe(0)
  expect(parameters[55]).toBe(0)
})

test('a preset keeps its own SDR output boundary before the look shader', () => {
  const parameters = lookParameters(
    {
      filter: { kind: 'sepia', intensity: 1 },
      adjust: { ...NEUTRAL_ADJUSTMENTS, contrast: -1, vignette: 0.5 },
      lut: null,
      mask: null,
      width: 1920,
      height: 1080,
    },
    false
  )
  expect(parameters[0]).toBe(0.5)
  expect(parameters[12]).toBe(0.25)
  expect(parameters[23]).toBe(2)
  expect(parameters[28]).toBeCloseTo(0.393, 6)
})

test('cube texels quantize like Android and retain red-fastest order', () => {
  const result = parseCube(
    'LUT_3D_SIZE 2\n0 0 0\n0.25 0 0\n0 0.5 0\n1 1 0\n0 0 0.75\n1 0 1\n0 1 1\n1 1 1\n'
  )
  expect(result._tag).toBe('Ok')
  if (result._tag !== 'Ok') return
  expect(Array.from(cubeTexels(result.lut))).toEqual([
    0, 0, 0, 255, 64, 0, 0, 255, 0, 128, 0, 255, 255, 255, 0, 255, 0, 0, 191,
    255, 255, 0, 255, 255, 0, 255, 255, 255, 255, 255, 255, 255,
  ])
  expect(parseCube('LUT_3D_SIZE 2\n1 1 1')._tag).toBe('Invalid')
})

test('filter ranges are half-open and overlaps compose in lane order even after a backwards seek', () => {
  const lane = createFilterLane()
  lane.configure([
    { id: 'warm', kind: 'warm', startUs: 10, endUs: 20, intensity: 1 },
    { id: 'mono', kind: 'mono', startUs: 15, endUs: 25, intensity: 1 },
  ])
  expect(lane.select(9)).toBe(true)
  expect(lane.active).toBe(false)
  expect(lane.select(10)).toBe(true)
  expect(lane.matrix[0]).toBeCloseTo(1.08, 6)
  expect(lane.select(11)).toBe(false)
  expect(lane.select(15)).toBe(true)
  expect(lane.matrix[0]).toBeCloseTo(0.2126 * 1.08, 6)
  expect(lane.matrix[1]).toBeCloseTo(lane.matrix[0]!, 6)
  expect(lane.select(20)).toBe(true)
  expect(lane.matrix[0]).toBeCloseTo(0.2126, 6)
  expect(lane.select(25)).toBe(true)
  expect(lane.active).toBe(false)
  expect(lane.select(10)).toBe(true)
  expect(lane.matrix[0]).toBeCloseTo(1.08, 6)
})
