import { describe, expect, it } from 'bun:test'
import { validateUploadReferences } from './media'
import { originalsReady } from './model'

describe('agent edit readiness', () => {
  it('waits until each referenced original is loaded or missing', () => {
    expect(originalsReady(['a', 'b'], { a: new File([], 'a') }, {})).toBe(false)
    expect(
      originalsReady(['a', 'b'], { a: new File([], 'a') }, { b: true })
    ).toBe(true)
  })
})

describe('agent upload references', () => {
  it('rejects local paths that should be resolved by the MCP server', () => {
    expect(() =>
      validateUploadReferences(
        [{ op: 'add_clip', media: { path: '/tmp/source.mp4' } }],
        0
      )
    ).toThrow('Local paths must be resolved by the MCP server')
  })
})
