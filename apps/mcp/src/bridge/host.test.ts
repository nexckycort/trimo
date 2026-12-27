import { afterEach, expect, test } from 'bun:test'
import WebSocket from 'ws'
import { packageVersion } from '../package-version.js'
import { startBridgeHost } from './host.ts'
import { messageText } from './message.js'

const hosts: ReturnType<typeof startBridgeHost>[] = []
const host = () => {
  const value = startBridgeHost({
    editorUrl: 'https://trimo-editor.evuo.cc',
  })
  hosts.push(value)
  return value
}

afterEach(async () => Promise.all(hosts.splice(0).map((item) => item.close())))

test('authenticates a controller and returns a pairing URL', async () => {
  const bridge = host()
  const { port, websocket } = await openEditor(bridge)
  sendHello(websocket, bridge.token)
  const welcome = await new Promise<string>((resolve) =>
    websocket.once('message', (data) => resolve(messageText(data)))
  )
  expect(JSON.parse(welcome)).toMatchObject({
    type: 'welcome',
    server: { name: 'trimo-mcp', version: packageVersion },
  })
  expect(await bridge.waitForController()).toBeDefined()
  expect(await bridge.pairingUrl()).toContain(`#agent=${port}.`)
  websocket.close()
})

test('rejects an origin outside the allowlist', async () => {
  const bridge = host()
  const port = await bridge.port
  const websocket = new WebSocket(`ws://127.0.0.1:${port}/trimo`, {
    origin: 'https://evil.example',
  })
  const code = await new Promise<number>((resolve) =>
    websocket.once('unexpected-response', (_request, response) =>
      resolve(response.statusCode ?? 0)
    )
  )
  expect(code).toBe(403)
})

test('closes malformed first frames without crashing the bridge', async () => {
  const bridge = host()
  const { websocket } = await openEditor(bridge)
  websocket.send('{not-json')
  await new Promise<void>((resolve) => websocket.once('close', resolve))
  expect(bridge.controller).toBeUndefined()
})

test('accepts preview frames larger than four MiB', async () => {
  const bridge = host()
  const { websocket } = await openEditor(bridge)
  sendHello(websocket, bridge.token)
  await new Promise<void>((resolve) =>
    websocket.once('message', () => resolve())
  )
  websocket.send(Buffer.alloc(5 * 1024 * 1024), { binary: true })
  await Bun.sleep(20)
  expect(websocket.readyState).toBe(WebSocket.OPEN)
  websocket.close()
})

const openEditor = async (bridge: ReturnType<typeof startBridgeHost>) => {
  const port = await bridge.port
  const websocket = new WebSocket(`ws://127.0.0.1:${port}/trimo`, {
    origin: 'https://trimo-editor.evuo.cc',
  })
  await new Promise<void>((resolve) => websocket.once('open', resolve))
  return { port, websocket }
}
const sendHello = (websocket: WebSocket, token: string) =>
  websocket.send(
    JSON.stringify({
      type: 'hello',
      v: 1,
      token,
      app: { name: 'Trimo', tabId: 'tab' },
      commands: [],
    })
  )

test('aborts pairing before the controller timeout', async () => {
  const bridge = host()
  const controller = new AbortController()
  const waiting = bridge.waitForController(60_000, controller.signal)
  controller.abort(new Error('Interrupted'))
  await expect(waiting).rejects.toThrow('Interrupted')
})
