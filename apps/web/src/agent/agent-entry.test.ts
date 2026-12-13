import { expect, test } from 'bun:test'
import { shouldLoadAgentFeatures } from './agent-loading'
import type { AgentStatus } from './agent-store'

const pairing = { port: 8765, token: 'a'.repeat(43) }
const load = (status: AgentStatus) =>
  shouldLoadAgentFeatures({ status, pendingPairing: null })

test('loads agent-only modules only after pairing state leaves idle', () => {
  expect(load('idle')).toBe(false)
  expect(
    shouldLoadAgentFeatures({ status: 'idle', pendingPairing: pairing })
  ).toBe(true)
  expect(load('resume')).toBe(true)
  expect(load('connecting')).toBe(false)
  expect(load('connected')).toBe(false)
  expect(load('ended')).toBe(false)
})
