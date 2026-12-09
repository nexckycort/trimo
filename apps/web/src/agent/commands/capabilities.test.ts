import { expect, test } from 'bun:test'
import { getCapabilities } from './capabilities'

test('reports the supported capability shape', () =>
  expect(getCapabilities(true)).toEqual({
    fonts: [],
    stickers: [],
    exportFormats: ['video/mp4'],
    gpu: true,
    limits: {},
  }))
