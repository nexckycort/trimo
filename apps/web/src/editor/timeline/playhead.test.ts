import { expect, test } from 'bun:test'
import {
  createPlayheadCell,
  readPlayheadUs,
  stepFrameUs,
  writePlayheadUs,
} from './playhead'

test('a playhead written past 35 minutes reads back whole', () => {
  const cell = createPlayheadCell()
  writePlayheadUs(cell, 3 * 3_600_000_000 + 17)
  expect(readPlayheadUs(cell)).toBe(3 * 3_600_000_000 + 17)
})

test('a clock update publishes only finite, safe microseconds', () => {
  const cell = createPlayheadCell()
  writePlayheadUs(cell, 4_000_000.6)
  writePlayheadUs(cell, Infinity)
  expect(readPlayheadUs(cell)).toBe(4_000_001)
})

test('stepping frames at 30 fps keeps moving past rounded frame times', () => {
  const forward = [1, 2, 3].reduce<number[]>(
    (times) => [...times, stepFrameUs(times.at(-1) ?? 0, 30, 1)],
    []
  )
  expect(forward).toEqual([33_333, 66_667, 100_000])
  expect(stepFrameUs(66_667, 30, -1)).toBe(33_333)
  expect(stepFrameUs(33_333, 30, -1)).toBe(0)
})

test('stepping from between frames lands on the neighbouring frame', () => {
  expect(stepFrameUs(50_000, 30, 1)).toBe(66_667)
  expect(stepFrameUs(50_000, 30, -1)).toBe(33_333)
  expect(stepFrameUs(1_000_000, 24, 1)).toBe(1_041_667)
})
