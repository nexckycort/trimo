import { describe, expect, it } from 'bun:test'
import { settleMediaLoads } from './settle-media-loads'

describe('settleMediaLoads', () => {
  it('waits for known media loads and ignores ids that have no pending load', async () => {
    let finish: (() => void) | undefined
    const loads = new Map([
      [
        'a',
        new Promise<void>((resolve) => {
          finish = resolve
        }),
      ],
    ])
    let settled = false
    const waiting = settleMediaLoads(['a', 'b'], loads).then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)
    finish?.()
    await waiting
    expect(settled).toBe(true)
  })
})
