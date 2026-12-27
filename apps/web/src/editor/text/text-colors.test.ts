import { expect, test } from 'bun:test'
import { TEXT_COLORS, uniqueSwatches } from './text-colors'

test('recent and brand colors cannot duplicate a preset radio', () => {
  const colors = [
    ...TEXT_COLORS,
    { hex: TEXT_COLORS[0].hex.toUpperCase() },
    { hex: TEXT_COLORS[1].hex },
  ]
  expect(uniqueSwatches(colors)).toEqual([...TEXT_COLORS])
})
