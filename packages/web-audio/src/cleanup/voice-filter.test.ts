import { expect, test } from 'bun:test'
import { voiceProfiles } from '@trimo/core'
import { createCleanupChain } from './chain.ts'

const level = (hz: number) => {
  const chain = createCleanupChain(48000)
  chain.configure({
    noiseReduction: 0,
    enhance: false,
    voiceProfile: voiceProfiles.phone,
  })
  const left = Float32Array.from(
    { length: 4800 },
    (_, i) => 0.1 * Math.sin((2 * Math.PI * hz * i) / 48000)
  )
  const right = new Float32Array(left.length)
  chain.process(left, right, left.length)
  expect(right.every((x) => x === 0)).toBe(true)
  return left.slice(480).reduce((sum, x) => sum + x * x, 0)
}
test('phone emphasizes speech over rumble and hiss without leaking across channels', () => {
  const speech = level(1650)
  expect(speech).toBeGreaterThan(level(80) * 100)
  expect(speech).toBeGreaterThan(level(10000) * 100)
})
