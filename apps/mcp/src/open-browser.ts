import { spawn } from 'node:child_process'
import { platform } from 'node:os'

export const openBrowser = (url: string) => {
  const command =
    platform() === 'darwin'
      ? 'open'
      : platform() === 'win32'
        ? 'cmd'
        : 'xdg-open'
  const args = platform() === 'win32' ? ['/c', 'start', '', url] : [url]
  const child = spawn(command, args, { detached: true, stdio: 'ignore' })
  child.on('error', () => undefined)
  child.unref()
}
