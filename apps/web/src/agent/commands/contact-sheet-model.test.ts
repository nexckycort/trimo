import { expect, test } from 'bun:test'
import { sampleTimesUs, sheetLayout } from './contact-sheet-model'

test('samples inside the asset and bounds both dimensions of the sheet', () => {
  expect(sampleTimesUs(400, 4)).toEqual([50, 150, 250, 350])
  expect(sampleTimesUs(0, 8)).toEqual([0])
  for (const [width, height] of [
    [1920, 1080],
    [1080, 1920],
    [8000, 10],
    [10, 8000],
  ] as const) {
    for (const max of [64, 768, 1920]) {
      const layout = sheetLayout(24, width, height, max)
      expect(layout.width).toBeLessThanOrEqual(max)
      expect(layout.height).toBeLessThanOrEqual(max)
      expect(layout.tileWidth).toBeGreaterThan(0)
      expect(layout.tileHeight).toBeGreaterThan(0)
    }
  }
})
