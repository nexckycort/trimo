import { expect, test } from 'bun:test'
import { messageText, parseMessage } from './message.js'

test('decodes socket buffers and ignores invalid JSON', () => {
  const message = Buffer.from('{"type":"hello"}')
  expect(messageText(message)).toBe('{"type":"hello"}')
  expect(parseMessage(message)).toEqual({ type: 'hello' })
  expect(parseMessage(Buffer.from('{'))).toBeUndefined()
})
