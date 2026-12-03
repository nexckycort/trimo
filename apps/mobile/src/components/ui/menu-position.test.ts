import { describe, expect, test } from 'bun:test'
import { menuPosition } from './menu-position'

const base = {
  menu: { width: 200, height: 150 },
  screen: { width: 400, height: 800 },
  insets: { top: 40, right: 0, bottom: 20, left: 0 },
  align: 'end' as const,
  sideOffset: 4,
  margin: 8,
}

const anchorAt = (x: number, y: number) => ({ x, y, width: 28, height: 28 })

describe('menuPosition', () => {
  test('opens below the anchor, aligned to its end', () => {
    expect(menuPosition({ ...base, anchor: anchorAt(300, 100) })).toEqual({
      side: 'bottom',
      top: 132,
      left: 128,
    })
  })

  test('aligns to the start or the center of the anchor', () => {
    const anchor = anchorAt(100, 100)
    expect(menuPosition({ ...base, anchor, align: 'start' }).left).toBe(100)
    expect(menuPosition({ ...base, anchor, align: 'center' }).left).toBe(14)
  })

  test('flips above the anchor when there is no room below', () => {
    expect(menuPosition({ ...base, anchor: anchorAt(300, 700) })).toEqual({
      side: 'top',
      top: 546,
      left: 128,
    })
  })

  test('stays inside the horizontal margins', () => {
    expect(menuPosition({ ...base, anchor: anchorAt(10, 100) }).left).toBe(8)
    const start = { ...base, align: 'start' as const }
    expect(menuPosition({ ...start, anchor: anchorAt(380, 100) }).left).toBe(
      192
    )
  })

  test('picks the roomier side and clamps when it fits on neither', () => {
    const tall = { ...base, menu: { width: 200, height: 500 } }
    expect(menuPosition({ ...tall, anchor: anchorAt(300, 300) })).toEqual({
      side: 'bottom',
      top: 272,
      left: 128,
    })
    expect(menuPosition({ ...tall, anchor: anchorAt(300, 500) })).toEqual({
      side: 'top',
      top: 48,
      left: 128,
    })
  })

  test('pins a menu taller than the screen to the top inset', () => {
    const huge = { ...base, menu: { width: 200, height: 900 } }
    expect(menuPosition({ ...huge, anchor: anchorAt(300, 300) }).top).toBe(48)
  })
})
