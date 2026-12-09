import { startBridgeHost } from './bridge/host.ts'
import { parseConfig } from './config.ts'

const config = parseConfig(process.argv.slice(2))
if (config.version) process.stdout.write('0.1.0\n')
else if (config.help)
  process.stdout.write('trimo-mcp [--editor-url URL] [--no-open]\n')
else {
  const bridge = startBridgeHost({
    editorUrl: config.editorUrl,
    extraOrigins: config.allowOrigins,
  })
  process.stderr.write(`${await bridge.pairingUrl()}\n`)
  process.on('SIGINT', () => void bridge.close())
  process.on('SIGTERM', () => void bridge.close())
  await bridge.waitForController()
}
