import { cleanupDownloads } from './bridge/download.ts'
import { startBridgeHost } from './bridge/host.ts'
import { createSession } from './bridge/session.ts'
import { parseConfig } from './config.ts'
import { isIterationCLI, parseProjectCommand } from './iteration-commands.ts'
import { packageVersion } from './package-version.ts'
import { createMcpServer } from './server.ts'

const args = process.argv.slice(2)
const config = parseConfig(args)
if (config.version) process.stdout.write(`${packageVersion}\n`)
else if (args[0] === 'skill') {
  const { installSkill } = await import('./install-skill.ts')
  await installSkill(args.slice(1)).catch(reportFailure)
} else if (args[0] === 'render') {
  const { runHeadlessRender } = await import('./render/run.ts')
  await runHeadlessRender(args.slice(1)).catch(reportFailure)
} else if (args[0] === 'fframes') {
  const { runFFramesCLI } = await import('./fframes-cli.ts')
  process.exitCode = await runFFramesCLI(args.slice(1)).catch((error) => {
    reportFailure(error)
    return 1
  })
} else if (args[0] === 'schema') {
  const { printSchema } = await import('./tools/print-schema.ts')
  process.exitCode = printSchema(args[1])
} else if (config.help || (args[0] === 'mcp' && args.length === 1))
  process.stdout.write(
    'trimo (or trimo-mcp) [--editor-url URL] [--no-open]\n' +
      'trimo mcp install <codex|claude>\n' +
      'trimo skill install <codex|claude>\n' +
      'trimo render --help\n' +
      'trimo schema [OP]\n' +
      'trimo inspect PATH | trimo --project PATH project inspect\n' +
      'trimo [--project PATH] call TOOL --json OBJECT [--image-dir DIR]\n' +
      'trimo analyze [--asset ID] [--kinds levels,loudness,silences]\n' +
      'trimo motion --from 4s --to 6s --frames 8\n' +
      'trimo render-range --from 4s --to 6s --output clip.mp4\n' +
      'trimo batch requests.json | trimo shell\n' +
      'trimo fframes /path/to/trusted/video-binary COMMAND [flags]\n' +
      'trimo [--help | --version]\n'
  )
else if (
  isIterationCLI(args) ||
  args[0] === 'inspect' ||
  args.includes('--project')
) {
  const { runIterationCLI } = await import('./iteration-cli.ts')
  await Promise.resolve()
    .then(() => parseProjectCommand(args))
    .then((invocation) =>
      runIterationCLI(invocation.command, config, invocation.projectPath)
    )
    .catch(reportFailure)
} else if (args[0] === 'mcp') {
  const { installMcpClient } = await import('./install-client.ts')
  process.exitCode = installMcpClient(args.slice(1))
} else {
  let bridge: ReturnType<typeof startBridgeHost>
  const session = createSession(async () => bridge.pairingUrl())
  bridge = startBridgeHost({
    editorUrl: config.editorUrl,
    extraOrigins: config.allowOrigins,
    version: packageVersion,
    onController: (socket, commands, app, features, access) =>
      session.attach(socket, commands, app, features, access),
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

function reportFailure(error: unknown) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
}
