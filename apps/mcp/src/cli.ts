import { startBridgeHost } from './bridge/host.ts'
import { createSession } from './bridge/session.ts'
import { parseConfig } from './config.ts'
import { createMcpServer } from './server.ts'

const config = parseConfig(process.argv.slice(2))
if (config.version) process.stdout.write('0.1.0\n')
else if (config.help)
  process.stdout.write('trimo-mcp [--editor-url URL] [--no-open]\n')
else {
  let bridge: ReturnType<typeof startBridgeHost>
  const session = createSession(async () => bridge.pairingUrl())
  bridge = startBridgeHost({
    editorUrl: config.editorUrl,
    extraOrigins: config.allowOrigins,
    onController: (socket, commands) => session.attach(socket, commands),
  })
  process.stderr.write(`${await bridge.pairingUrl()}\n`)
  process.on('SIGINT', () => void bridge.close())
  process.on('SIGTERM', () => void bridge.close())
  await createMcpServer(session, bridge)
}
