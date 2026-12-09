import { spawn } from 'node:child_process'
import { platform } from 'node:os'

export const openBrowser = (url: string) => {
  const windows = platform() === 'win32'
  const options = {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  } as const
  const child = windows
    ? spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Start-Process -FilePath $env:TRIMO_MCP_PAIRING_URL',
        ],
        { ...options, env: { ...process.env, TRIMO_MCP_PAIRING_URL: url } }
      )
    : spawn(platform() === 'darwin' ? 'open' : 'xdg-open', [url], options)
  child.on('error', () => undefined)
  child.unref()
}
