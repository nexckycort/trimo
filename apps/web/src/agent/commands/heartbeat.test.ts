import { describe, expect, it } from 'bun:test'
import { withHeartbeat } from './heartbeat'

describe('agent heartbeat', () => {
  it('reports progress during a silent wait and stops when it settles', async () => {
    const progress: number[] = []
    const task = Bun.sleep(18)
    const waiting = withHeartbeat(task, () => progress.push(Date.now()), 5)
    await waiting
    const count = progress.length
    await Bun.sleep(10)
    expect(count).toBeGreaterThan(0)
    expect(progress).toHaveLength(count)
  })
})
