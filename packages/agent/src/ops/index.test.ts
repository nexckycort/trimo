import { expect, test } from 'bun:test'
import { Schema } from 'effect'
import { EditOp } from './index.ts'

test('edit op optional fields reject null while explicit nullable fields accept it', () => {
  const decode = Schema.decodeUnknownResult(EditOp)
  expect(
    decode({ op: 'add_clip', media: { assetId: 'asset' }, id: null })._tag
  ).toBe('Failure')
  expect(decode({ op: 'set_clip_look', clipId: '*', filter: null })._tag).toBe(
    'Success'
  )
})
