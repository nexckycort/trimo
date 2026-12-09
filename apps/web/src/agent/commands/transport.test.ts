import { describe, expect, it } from 'bun:test'
import { transportResult } from './model'

describe('agent transport result', () => {
  it('reports playback and playhead state', () => {
    expect(transportResult(true, 1_500_000)).toEqual({
      playing: true,
      playheadUs: 1_500_000,
    })
  })
})
