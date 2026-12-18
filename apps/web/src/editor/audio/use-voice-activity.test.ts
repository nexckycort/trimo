import { expect, test } from 'bun:test'
import { voiceStatus } from './use-voice-activity'

test('voice status only counts failures for windows still in the project', () => {
  const voice = { assetId: 'voice', fromUs: 0, toUs: 1_000_000 }
  const failed = ['voice|0|1000000']
  expect(voiceStatus([voice], [])).toBe('listening')
  expect(voiceStatus([voice], failed)).toBe('failed')
  expect(voiceStatus([voice, { ...voice, toUs: 2_000_000 }], failed)).toBe(
    'listening'
  )
  expect(voiceStatus([], failed)).toBe('ready')
})
