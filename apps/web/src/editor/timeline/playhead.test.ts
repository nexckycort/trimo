import { expect, test } from 'bun:test'
import { createPlayheadCell, readPlayheadUs, writePlayheadUs } from './playhead'

test('a playhead written past 35 minutes reads back whole', () => {
  const cell = createPlayheadCell()
  writePlayheadUs(cell, 3 * 3_600_000_000 + 17)
  expect(readPlayheadUs(cell, 0)).toBe(3 * 3_600_000_000 + 17)
})

test('a read during a write keeps the previous time', () => {
  const cell = createPlayheadCell()
  writePlayheadUs(cell, 5_000_000)
  Atomics.add(cell, 0, 1)
  expect(readPlayheadUs(cell, 4_000_000)).toBe(4_000_000)
})
