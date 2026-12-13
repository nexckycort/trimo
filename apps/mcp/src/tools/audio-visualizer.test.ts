import { expect, test } from 'bun:test'
import { visualizerArgs } from './audio-visualizer.js'

const base = {
  mode: 'spectrum' as const,
  color: '#ffb454',
  sourceStartUs: 2_000_000,
  durationUs: 1_033_000,
  fps: 30,
}
test('uses argument arrays, source offset, ceil frame count and no duplicate audio', () => {
  const result = visualizerArgs('/tmp/a b.wav', '/tmp/out.mp4', base)
  expect(result.chroma).toBe('#00ff00')
  expect(result.args[result.args.indexOf('-ss') + 1]).toBe('2.000000')
  expect(result.args[result.args.indexOf('-i') + 1]).toBe('/tmp/a b.wav')
  expect(result.args[result.args.indexOf('-frames:v') + 1]).toBe('31')
  expect(result.args).toContain('-an')
  expect(visualizerArgs('a', 'b', { ...base, color: '#00ff00' }).chroma).toBe(
    '#ff00ff'
  )
  expect(() =>
    visualizerArgs('a', 'b', { ...base, color: 'red;script' })
  ).toThrow()
})
