import { expect, test } from 'bun:test'
import { createProject, type TextOverlay } from '@trimo/core'
import { layoutDiagnostics } from './diagnostics.ts'

const text = (id: string, startUs: number, endUs: number): TextOverlay => ({
  id,
  text: id,
  startUs,
  endUs,
  x: 0.5,
  y: 0.5,
  size: 0.06,
  color: '#ffffff',
  background: false,
  keyframes: [],
  font: 'system',
  align: 'center',
  stroke: null,
  shadow: false,
  animIn: { kind: 'none', durationUs: 400_000 },
  animOut: { kind: 'none', durationUs: 400_000 },
})

const withTexts = (texts: TextOverlay[]) => ({
  ...createProject({ id: 'p', name: 'Project', now: 0 }),
  texts,
})

test('does not report truncation for boundaries outside the range', () => {
  const layout = layoutDiagnostics(
    withTexts(
      Array.from({ length: 300 }, (_, i) => ({
        ...text(`c${i}`, i * 1_000_000, i * 1_000_000 + 900_000),
        group: 'captions' as const,
      }))
    ),
    { startUs: 0, endUs: 5_000_000 }
  )
  expect(layout.issues).toEqual([])
  expect(layout.sampledTimes).toBeLessThan(40)
  expect(layout.truncated).toBe(false)
})

test('reports truncation when more than 512 times fall inside the range', () => {
  const layout = layoutDiagnostics(
    withTexts(
      Array.from({ length: 300 }, (_, i) =>
        text(`c${i}`, i * 1_000, i * 1_000 + 500)
      )
    ),
    { startUs: 0, endUs: 300_000 }
  )
  expect(layout.issues).toEqual([])
  expect(layout.sampledTimes).toBe(512)
  expect(layout.truncated).toBe(true)
})

const codes = (texts: TextOverlay[]) =>
  layoutDiagnostics(withTexts(texts), {
    startUs: 0,
    endUs: 1_000_000,
  }).issues.map((issue) => issue.ids.join())

test('layers of one text block may overlap each other', () => {
  const block = [
    { ...text('a', 0, 1_000_000), block: 'b' },
    { ...text('c', 0, 1_000_000), block: 'b' },
  ]
  expect(codes(block)).toEqual([])
  expect(codes([...block, text('d', 0, 1_000_000)])).toContain('a,d')
})

test('counts only sampled times up to the issue limit', () => {
  const layout = layoutDiagnostics(
    withTexts(
      Array.from({ length: 26 }, (_, i) => text(`t${i}`, 0, 1_000_000))
    ),
    { startUs: 0, endUs: 1_000_000 }
  )
  expect(layout.issues).toHaveLength(300)
  expect(layout.truncated).toBe(true)
  expect(layout.sampledTimes).toBe(1)
})
