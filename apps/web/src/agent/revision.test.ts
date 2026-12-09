import { describe, expect, it } from 'bun:test'
import { createRevisionTracker } from './revision'

describe('agent revision tracking', () => {
  it('increments only when the present project reference changes', () => {
    const first = {}
    const next = {}
    const revision = createRevisionTracker(first)
    expect(revision.value()).toBe(0)
    expect(revision.observe(first)).toBe(0)
    expect(revision.observe(next)).toBe(1)
    expect(revision.observe(next)).toBe(1)
  })
})
