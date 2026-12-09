import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'

declare const TRIMO_MCP_STANDALONE: boolean

export const installMcpClient = (args: readonly string[]): number => {
  const client = args[1]
  if (
    args.length !== 2 ||
    args[0] !== 'install' ||
    (client !== 'codex' && client !== 'claude')
  ) {
    process.stderr.write('Usage: trimo mcp install <codex|claude>\n')
    return 1
  }

  if (typeof TRIMO_MCP_STANDALONE === 'undefined' || !TRIMO_MCP_STANDALONE) {
    process.stderr.write(
      'MCP registration requires the standalone Trimo binary. Download a release or run bun run build:binary.\n'
    )
    return 1
  }

  const command = realpathSync(process.execPath)
  const options =
    client === 'claude' ? ['--transport', 'stdio', '--scope', 'user'] : []
  const result = spawnSync(
    client,
    ['mcp', 'add', ...options, 'trimo', '--', command],
    {
      stdio: ['ignore', 'inherit', 'inherit'],
    }
  )
  if (
    result.error &&
    'code' in result.error &&
    result.error.code === 'ENOENT'
  ) {
    process.stderr.write(
      `Could not find '${client}' on PATH. Install the ${client === 'codex' ? 'Codex' : 'Claude Code'} CLI and try again.\n`
    )
    return 1
  }
  if (result.status !== 0) {
    const detail =
      result.error?.message ?? result.signal ?? `exit ${result.status}`
    process.stderr.write(
      `Could not register Trimo with ${client} (${detail}).\n`
    )
    return result.status ?? 1
  }

  process.stdout.write(
    'Trimo MCP registered. Restart your client, ask it to use connect, then approve the connection in Trimo.\n'
  )
  return 0
}
