import { describe, expect, test } from 'bun:test'
import {
  decodeEditorMessage,
  decodeServerMessage,
  PROTOCOL_VERSION,
} from './protocol.ts'

describe('protocol', () => {
  test('decodes editor messages', () => {
    expect(
      decodeEditorMessage({
        type: 'hello',
        v: 1,
        token: 'x',
        commands: [],
      })._tag === 'Success'
    ).toBe(true)
    expect(
      decodeEditorMessage({ type: 'progress', id: '1', progress: 0.5 })._tag ===
        'Success'
    ).toBe(true)
    expect(decodeEditorMessage({ type: 'unknown' })._tag === 'Success').toBe(
      false
    )
    expect(
      decodeEditorMessage({ type: 'hello', v: 1 })._tag === 'Success'
    ).toBe(false)
  })

  test('decodes editor identity metadata in hello messages', () => {
    const decoded = decodeEditorMessage({
      type: 'hello',
      v: 1,
      token: 'x',
      commands: [],
      app: { name: 'Trimo', tabId: 'editor-tab' },
    })
    expect(decoded._tag === 'Success' && decoded.success).toMatchObject({
      app: { name: 'Trimo', tabId: 'editor-tab' },
    })
  })

  test('decodes the features an editor advertises in hello', () => {
    const decoded = decodeEditorMessage({
      type: 'hello',
      v: 1,
      token: 'x',
      commands: [],
      features: ['edit.dryRun'],
    })
    expect(decoded._tag === 'Success' && decoded.success).toMatchObject({
      features: ['edit.dryRun'],
    })
  })

  test('decodes server messages', () => {
    expect(
      decodeServerMessage({
        type: 'request',
        id: '1',
        command: 'state.get',
        params: {},
      })._tag === 'Success'
    ).toBe(true)
    expect(decodeServerMessage({ type: 'request' })._tag === 'Success').toBe(
      false
    )
  })

  test('keeps protocol version stable', () => expect(PROTOCOL_VERSION).toBe(1))
})
