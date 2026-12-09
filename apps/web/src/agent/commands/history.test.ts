import { describe, expect, it } from 'bun:test'
import { historyResult } from './model'

describe('agent history result', () => {
  it('reports applied steps and current capabilities', () => {
    expect(historyResult(2, 7, true, false)).toEqual({
      applied: 2,
      revision: 7,
      canUndo: true,
      canRedo: false,
    })
  })
})
