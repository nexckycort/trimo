import { expect, test } from 'bun:test'
import { Schema } from 'effect'
import { MediaRef } from './parts.ts'

test('accepts MCP path media references at the edit boundary', () => {
  expect(
    Schema.decodeUnknownResult(MediaRef)({ path: '/tmp/source.mp4' })._tag
  ).toBe('Success')
})
