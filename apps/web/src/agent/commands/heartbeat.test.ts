import { describe, expect, it } from 'bun:test'
import { withHeartbeat } from './heartbeat'

const noop = () => undefined

describe('agent heartbeat', () => {
  it('reports progress during a silent wait and stops when it settles', async () => {
    let finish: (value: string) => void = noop
    let tick: () => void = noop
    let cleared = false
    const task = new Promise<string>((resolve) => {
      finish = resolve
    })
    let progress = 0
    const waiting = withHeartbeat(
      task,
      () => {
        progress += 1
      },
      10,
      (callback) => {
        tick = callback
        return () => {
          cleared = true
        }
      }
    )
    tick()
    tick()
    expect(progress).toBe(2)
    finish('done')
    await expect(waiting).resolves.toBe('done')
    expect(cleared).toBe(true)
  })
})
