import { describe, expect, it } from 'bun:test'
import { originalsReady } from './model'

describe('agent edit readiness', () => {
  it('waits until each referenced original is loaded or missing', () => {
    expect(originalsReady(['a', 'b'], { a: new File([], 'a') }, {})).toBe(false)
    expect(
      originalsReady(['a', 'b'], { a: new File([], 'a') }, { b: true })
    ).toBe(true)
  })
})
