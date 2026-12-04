import { expect, test } from 'bun:test'
import {
  hexToRgb,
  hsvToHex,
  hsvToRgb,
  normalizeHex,
  parseChannel,
  rgbToHex,
  rgbToHsv,
  unitAt,
} from './color-math'

test('hex input is normalized to lowercase #rrggbb', () => {
  expect(normalizeHex('#FF8800')).toBe('#ff8800')
  expect(normalizeHex(' ff8800 ')).toBe('#ff8800')
  expect(normalizeHex('#f80')).toBe('#ff8800')
  expect(normalizeHex('f80')).toBe('#ff8800')
})

test('anything that is not a 3 or 6 digit hex is rejected', () => {
  expect(normalizeHex('')).toBeNull()
  expect(normalizeHex('#ff88')).toBeNull()
  expect(normalizeHex('#gg8800')).toBeNull()
  expect(normalizeHex('red')).toBeNull()
})

test('a channel is an integer from 0 to 255', () => {
  expect(parseChannel('0')).toBe(0)
  expect(parseChannel(' 255 ')).toBe(255)
  expect(parseChannel('256')).toBeNull()
  expect(parseChannel('-1')).toBeNull()
  expect(parseChannel('1.5')).toBeNull()
  expect(parseChannel('')).toBeNull()
})

test('hex and rgb convert both ways', () => {
  expect(hexToRgb('#ff8800')).toEqual({ r: 255, g: 136, b: 0 })
  expect(rgbToHex({ r: 255, g: 136, b: 0 })).toBe('#ff8800')
  expect(rgbToHex({ r: 300, g: -4, b: 15.6 })).toBe('#ff0010')
})

test('primary and gray colors convert to hsv', () => {
  expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 1, v: 1 })
  expect(rgbToHsv({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 1, v: 1 })
  expect(rgbToHsv({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 1, v: 1 })
  expect(rgbToHsv({ r: 255, g: 0, b: 255 })).toEqual({ h: 300, s: 1, v: 1 })
  expect(rgbToHsv({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, v: 0 })
  expect(rgbToHsv({ r: 128, g: 128, b: 128 }).s).toBe(0)
})

test('hsv converts to rgb across every hue sector', () => {
  expect(hsvToRgb({ h: 0, s: 1, v: 1 })).toEqual({ r: 255, g: 0, b: 0 })
  expect(hsvToRgb({ h: 60, s: 1, v: 1 })).toEqual({ r: 255, g: 255, b: 0 })
  expect(hsvToRgb({ h: 180, s: 1, v: 1 })).toEqual({ r: 0, g: 255, b: 255 })
  expect(hsvToRgb({ h: 360, s: 1, v: 1 })).toEqual({ r: 255, g: 0, b: 0 })
  expect(hsvToRgb({ h: 0, s: 0, v: 1 })).toEqual({ r: 255, g: 255, b: 255 })
  expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe('#000080')
})

test('every hex survives a round trip through hsv', () => {
  const samples = [
    '#ff8800',
    '#123456',
    '#abcdef',
    '#000000',
    '#ffffff',
    '#7f7f80',
  ]
  samples.forEach((hex) => {
    expect(hsvToHex(rgbToHsv(hexToRgb(hex)))).toBe(hex)
  })
})

test('a touch position maps to a clamped unit value', () => {
  expect(unitAt(50, 200)).toBe(0.25)
  expect(unitAt(-10, 200)).toBe(0)
  expect(unitAt(250, 200)).toBe(1)
  expect(unitAt(10, 0)).toBe(0)
})
