import { describe, expect, it } from 'bun:test'
import { settlesWithin } from './model'

describe('agent readiness wait', () => {
  it('reports completion or timeout', async () => {
    await expect(settlesWithin(Promise.resolve(), 100)).resolves.toBe(true)
    await expect(settlesWithin(new Promise(() => undefined), 0)).resolves.toBe(
      false
    )
  })

  it('can be cancelled', async () => {
    const controller = new AbortController()
    const waiting = settlesWithin(
      new Promise(() => undefined),
      100,
      controller.signal
    )
    controller.abort()
    await expect(waiting).rejects.toMatchObject({ code: 'cancelled' })
  })
})
