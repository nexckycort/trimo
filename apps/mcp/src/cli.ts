import { cleanupDownloads } from './bridge/download.ts'
import { startBridgeHost } from './bridge/host.ts'
import { createSession } from './bridge/session.ts'
import { parseConfig } from './config.ts'
import { packageVersion } from './package-version.ts'
import { createMcpServer } from './server.ts'

const config = parseConfig(process.argv.slice(2))
if (config.version) process.stdout.write(`${packageVersion}\n`)
else if (config.help)
  process.stdout.write('trimo-mcp [--editor-url URL] [--no-open]\n')
else {
  let bridge: ReturnType<typeof startBridgeHost>
  const session = createSession(async () => bridge.pairingUrl())
  bridge = startBridgeHost({
    editorUrl: config.editorUrl,
    extraOrigins: config.allowOrigins,
    version: packageVersion,
    onController: (socket, commands, app) =>
      session.attach(socket, commands, app),
  })
  process.stderr.write(`${await bridge.pairingUrl()}\n`)
  const shutdown = () =>
    void bridge
      .close()
      .then(cleanupDownloads)
      .finally(() => process.exit(0))
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  process.stdin.on('end', shutdown)
  process.stdin.on('close', shutdown)
  await createMcpServer(session, bridge, undefined, config.open)
}
