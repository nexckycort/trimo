import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import {
  decodeEditorMessage,
  isAllowedOrigin,
  PROTOCOL_VERSION,
} from '@trimo/agent'
import { WebSocketServer, type RawData, type WebSocket } from 'ws'
import { packageVersion } from '../package-version.js'

export const startBridgeHost = (options: {
  editorUrl: string
  extraOrigins?: readonly string[]
  version?: string
  onController?: (
    socket: WebSocket,
    commands: readonly string[],
    app?: { name: string; tabId: string }
  ) => void
}) => {
  const token = randomBytes(32).toString('base64url')
  const server = createServer((_request, response) => {
    response.writeHead(404)
    response.end()
  })
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024 * 1024,
  })
  let controller: WebSocket | undefined
  let connectWaiters: (() => void)[] = []
  server.on('upgrade', (request, socket, head) => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    const origin = request.headers.origin
    if (
      request.url !== '/trimo' ||
      request.headers.host !== `127.0.0.1:${port}` ||
      !origin ||
      !isAllowedOrigin(origin, options.extraOrigins)
    ) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
      socket.destroy()
      return
    }
    sockets.handleUpgrade(request, socket, head, (websocket) =>
      sockets.emit('connection', websocket, request)
    )
  })
  sockets.on('connection', (websocket) => {
    websocket.on('error', () => undefined)
    let authenticated = false
    let missedPongs = 0
    const timeout = setTimeout(() => {
      if (!authenticated) websocket.close(4401)
    }, 5_000)
    websocket.once('message', (data, binary) => {
      const decoded = binary
        ? undefined
        : decodeEditorMessage(parseMessage(data))
      if (
        !decoded ||
        decoded._tag !== 'Success' ||
        decoded.success.type !== 'hello' ||
        !sameToken(decoded.success.token, token)
      ) {
        websocket.close(4401)
        return
      }
      if (decoded.success.v !== PROTOCOL_VERSION) {
        websocket.send(JSON.stringify({ type: 'bye', reason: 'version' }))
        websocket.close(4400)
        return
      }
      clearTimeout(timeout)
      authenticated = true
      if (controller && controller !== websocket) {
        controller.send(JSON.stringify({ type: 'bye', reason: 'replaced' }))
        controller.close(4409)
      }
      controller = websocket
      options.onController?.(
        websocket,
        decoded.success.commands,
        decoded.success.app
      )
      websocket.send(
        JSON.stringify({
          type: 'welcome',
          v: PROTOCOL_VERSION,
          server: {
            name: 'trimo-mcp',
            version: options.version ?? packageVersion,
          },
        })
      )
      connectWaiters.splice(0).forEach((resolve) => resolve())
      websocket.on('close', () => {
        if (controller === websocket) controller = undefined
      })
      websocket.on('pong', () => {
        missedPongs = 0
      })
      const heartbeat = setInterval(() => {
        missedPongs += 1
        if (missedPongs > 2) websocket.terminate()
        else websocket.ping()
      }, 15_000)
      websocket.on('close', () => clearInterval(heartbeat))
    })
  })
  const listening = new Promise<number>((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      resolve(address && typeof address === 'object' ? address.port : 0)
    })
  )
  const waitForController = (timeoutMs = 5_000) =>
    controller
      ? Promise.resolve(controller)
      : new Promise<WebSocket | undefined>((resolve) => {
          const timeout = setTimeout(() => resolve(undefined), timeoutMs)
          connectWaiters.push(() => {
            clearTimeout(timeout)
            resolve(controller)
          })
        })
  return {
    token,
    port: listening,
    get controller() {
      return controller
    },
    pairingUrl: async () =>
      `${options.editorUrl}/#agent=${await listening}.${token}`,
    waitForController,
    close: () =>
      new Promise<void>((resolve) => {
        controller?.send(JSON.stringify({ type: 'bye', reason: 'shutdown' }))
        controller?.close()
        server.close(() => resolve())
      }),
  }
}

const sameToken = (received: string, expected: string) => {
  const actualBytes = Buffer.from(received)
  const expectedBytes = Buffer.from(expected)
  return (
    actualBytes.length === expectedBytes.length &&
    timingSafeEqual(actualBytes, expectedBytes)
  )
}

const messageText = (data: RawData) =>
  Array.isArray(data)
    ? Buffer.concat(data).toString()
    : data instanceof ArrayBuffer
      ? Buffer.from(new Uint8Array(data)).toString()
      : data.toString()

const parseMessage = (data: RawData) => {
  try {
    return JSON.parse(messageText(data))
  } catch {
    return undefined
  }
}
