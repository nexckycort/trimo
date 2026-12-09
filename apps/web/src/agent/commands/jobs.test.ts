import { describe, expect, it } from 'bun:test'
import { addedClipId, reverseChanged } from './jobs-model'

describe('agent media job results', () => {
  it('detects whether reverse state changed', () => {
    expect(reverseChanged(false, true)).toBe(true)
    expect(reverseChanged(true, false)).toBe(true)
    expect(reverseChanged(false, false)).toBe(false)
  })

  it('finds the clip added by a freeze frame operation', () => {
    expect(
      addedClipId([{ id: 'clip-a' }], [{ id: 'clip-a' }, { id: 'clip-b' }])
    ).toBe('clip-b')
    expect(addedClipId([{ id: 'clip-a' }], [{ id: 'clip-a' }])).toBeUndefined()
  })
})
