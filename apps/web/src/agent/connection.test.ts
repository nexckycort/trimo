import { describe, expect, it } from 'bun:test'
import {
  isLoopbackOrigin,
  createConnectGate,
  canReconnect,
  readLoopbackPermission,
  reconnectDelay,
} from './connection'

describe('agent connection helpers', () => {
  it('ignores an earlier connect attempt after a concurrent retry starts', () => {
    const gate = createConnectGate()
    const first = gate.begin()
    const second = gate.begin()
    expect(gate.isCurrent(first)).toBe(false)
    expect(gate.isCurrent(second)).toBe(true)
  })
  it('allows reconnecting stopped states but not active states', () => {
    expect(canReconnect('replaced')).toBe(true)
    expect(canReconnect('ended')).toBe(true)
    expect(canReconnect('blocked')).toBe(true)
    expect(canReconnect('idle')).toBe(false)
    expect(canReconnect('connected')).toBe(false)
  })
  it('uses the loopback host for local development without a permission query', async () => {
    let queried = false
    const state = await readLoopbackPermission(
      'http://localhost:5173',
      async () => {
        queried = true
        return { state: 'prompt' }
      }
    )
    expect(state).toBe('unsupported')
    expect(queried).toBe(false)
    expect(isLoopbackOrigin('http://127.0.0.1:5173')).toBe(true)
    expect(isLoopbackOrigin('https://trimo-web.pages.dev')).toBe(false)
  })

  it('reads loopback permission and treats query failures as unsupported', async () => {
    await expect(
      readLoopbackPermission('https://trimo-web.pages.dev', async () => ({
        state: 'prompt',
      }))
    ).resolves.toBe('prompt')
    await expect(
      readLoopbackPermission('https://trimo-web.pages.dev', async () => {
        throw new Error('unsupported')
      })
    ).resolves.toBe('unsupported')
  })

  it('uses the planned bounded exponential reconnect delays', () => {
    expect([0, 1, 2, 3, 4, 5].map(reconnectDelay)).toEqual([
      500,
      1_000,
      2_000,
      4_000,
      8_000,
      undefined,
    ])
  })
})
