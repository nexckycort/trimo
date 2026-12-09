import { expect, test } from 'bun:test'
import { beginExport, isExporting } from './export-status'

test('tracks active export jobs until each one finishes', () => {
  const finishFirst = beginExport()
  const finishSecond = beginExport()
  expect(isExporting()).toBe(true)
  finishFirst()
  expect(isExporting()).toBe(true)
  finishSecond()
  expect(isExporting()).toBe(false)
})
