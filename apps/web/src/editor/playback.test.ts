import { describe, expect, it } from 'bun:test'
import { renderedFrame } from './playback'

describe('rendered preview frame', () => {
  it('returns null when no engine is attached', async () => {
    await expect(renderedFrame(0, 10)).resolves.toBeNull()
  })
})
