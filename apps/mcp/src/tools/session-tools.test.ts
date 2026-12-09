import { expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { startBridgeHost } from '../bridge/host.js'
import { createSession } from '../bridge/session.js'
import { createSessionTools } from './session-tools.js'

it('does not open another editor tab when a controller is already attached', async () => {
  const bridge = startBridgeHost({ editorUrl: 'https://trimo-editor.nyv.app' })
  const session = createSession(async () => bridge.pairingUrl())
  const controller = Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    send: () => {},
  })
  session.attach(controller, [], { name: 'Trimo', tabId: 'test-tab' })
  let launches = 0
  const connect = createSessionTools(
    session,
    bridge,
    true,
    () => launches++
  ).find((tool) => tool.name === 'connect')
  if (!connect) throw new Error('Connect tool missing')
  const result = await connect.run(
    { wait: false },
    {
      signal: new AbortController().signal,
      onProgress: () => {},
    }
  )
  expect(launches).toBe(0)
  expect(result).toMatchObject({
    app: { name: 'Trimo', tabId: 'test-tab' },
  })
  await bridge.close()
})
