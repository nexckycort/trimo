import { afterEach, expect, test } from 'bun:test'
import { chmod, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const installer = Bun.file(new URL('../install.sh', import.meta.url))
const binary = '#!/bin/bash\nprintf ran > "$HOME/launched"\n'
const digest = new Bun.CryptoHasher('sha256').update(binary).digest('hex')
const release = 'mcp-v1.2.3'
let dir: string | undefined

afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
})

const install = async (
  os: string,
  arch: string,
  version: string,
  checksum: string
) => {
  dir = await mkdtemp(join(tmpdir(), 'trimo-install-'))
  const commands = join(dir, 'commands')
  await mkdir(commands)
  await Bun.write(
    join(commands, 'uname'),
    `#!/bin/bash\ncase "$1" in -s) echo '${os}';; -m) echo '${arch}';; esac\n`
  )
  await Bun.write(
    join(commands, 'curl'),
    `#!/bin/bash
set -euo pipefail
case "\${!#}" in
  'https://api.github.com/repos/nexckycort/trimo/releases?per_page=100&page=1')
    printf '[\\n  {\\n    "tag_name": "mobile/v1.3.2",\\n    "name": "Trimo mobile"\\n  }\\n]\\n' ;;
  'https://api.github.com/repos/nexckycort/trimo/releases?per_page=100&page=2')
    printf '[\\n  {\\n    "tag_name": "${release}",\\n    "name": "Trimo MCP"\\n  }\\n]\\n' ;;
  "https://github.com/nexckycort/trimo/releases/download/$MOCK_TAG/checksums.txt")
    cp "$HOME/checksums.txt" "$5" ;;
  "https://github.com/nexckycort/trimo/releases/download/$MOCK_TAG/$MOCK_ASSET")
    cp "$HOME/asset" "$5" ;;
  *) exit 22 ;;
esac
`
  )
  await chmod(join(commands, 'curl'), 0o755)
  await chmod(join(commands, 'uname'), 0o755)
  const asset =
    os === 'Darwin' ? 'trimo-mcp-darwin-x64' : 'trimo-mcp-linux-arm64'
  await Bun.write(join(dir, 'asset'), binary)
  await Bun.write(
    join(dir, 'checksums.txt'),
    `${checksum}  ${asset}\n${digest}  trimo-mcp-windows-x64.exe\n`
  )
  const bin = join(dir, '.local/bin')
  const destination = join(bin, 'trimo-mcp')
  await Bun.write(destination, 'previous installation')
  const result = Bun.spawnSync(['bash'], {
    stdin: installer,
    env: {
      ...process.env,
      HOME: dir,
      PATH: `${commands}:${process.env.PATH}`,
      TRIMO_MCP_VERSION: version,
      MOCK_TAG: version ? `mcp-v${version}` : release,
      MOCK_ASSET: asset,
    },
  })
  expect(await readdir(bin)).toEqual(['trimo-mcp'])
  expect(await Bun.file(join(dir, 'launched')).exists()).toBe(false)
  return { result, destination }
}

test.skipIf(process.platform === 'win32')(
  'installs the latest MCP asset even when newer mobile releases appear first',
  async () => {
    const { result, destination } = await install(
      'Linux',
      'aarch64',
      '',
      digest
    )
    expect(result.stderr.toString()).toBe('')
    expect(result.exitCode).toBe(0)
    expect(result.stdout.toString()).toContain('outside PATH')
    expect(await Bun.file(destination).text()).toBe(binary)
  }
)

test.skipIf(process.platform === 'win32')(
  'checks a pinned macOS asset before replacing an existing binary',
  async () => {
    const { result, destination } = await install(
      'Darwin',
      'x86_64',
      '1.0.0',
      '0'.repeat(64)
    )
    expect(result.exitCode).toBe(1)
    expect(result.stderr.toString()).toContain(
      'checksum mismatch for trimo-mcp-darwin-x64'
    )
    expect(await Bun.file(destination).text()).toBe('previous installation')
  }
)
