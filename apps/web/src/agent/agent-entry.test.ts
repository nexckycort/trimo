import { expect, test } from 'bun:test'
import { shouldLoadAgentFeatures } from './agent-loading'

test('loads agent-only modules only after pairing state leaves idle', () => {
  expect(shouldLoadAgentFeatures('idle')).toBe(false)
  expect(shouldLoadAgentFeatures('consent')).toBe(true)
  expect(shouldLoadAgentFeatures('resume')).toBe(true)
  expect(shouldLoadAgentFeatures('connecting')).toBe(false)
  expect(shouldLoadAgentFeatures('connected')).toBe(false)
  expect(shouldLoadAgentFeatures('ended')).toBe(false)
})
