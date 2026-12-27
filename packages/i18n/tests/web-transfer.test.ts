import { expect, test } from 'bun:test'
import { enWebTransfer } from '../src/en-web-transfer.ts'
import { esWebTransfer } from '../src/es-web-transfer.ts'

test('undecodable clips use the localized count and codec', () => {
  expect(enWebTransfer.transfer.undecodable(1, 'avc')).toBe(
    '1 clip uses avc, which this phone cannot play.'
  )
  expect(enWebTransfer.transfer.undecodable(2, 'avc')).toBe(
    '2 clips use avc, which this phone cannot play.'
  )
  expect(esWebTransfer.transfer.undecodable(1, 'avc')).toBe(
    '1 clip usa avc, que este celular no puede reproducir.'
  )
  expect(esWebTransfer.transfer.undecodable(2, 'avc')).toBe(
    '2 clips usan avc, que este celular no puede reproducir.'
  )
})
