import { describe, expect, test } from 'bun:test'
import { backStep, barScope } from './scope'

const clip = { scope: 'clip', id: 'a' } as const

describe('barScope', () => {
  test('shows root when nothing is selected and no menu is open', () => {
    expect(barScope(null, null)).toBe('root')
  })

  test('shows an open menu over root', () => {
    expect(barScope(null, 'menu:audio')).toBe('menu:audio')
  })

  test('lets a selection win over a menu', () => {
    expect(barScope('clip', 'menu:audio')).toBe('clip')
  })
})

describe('backStep', () => {
  test('closes the panel first', () => {
    expect(
      backStep({ panelId: 'clip.speed', selection: clip, menu: 'menu:audio' })
    ).toBe('closePanel')
  })

  test('then clears the selection', () => {
    expect(backStep({ panelId: null, selection: clip, menu: 'menu:a' })).toBe(
      'clearSelection'
    )
  })

  test('then closes the menu', () => {
    expect(backStep({ panelId: null, selection: null, menu: 'menu:a' })).toBe(
      'closeMenu'
    )
  })

  test('does nothing at root', () => {
    expect(backStep({ panelId: null, selection: null, menu: null })).toBeNull()
  })
})
