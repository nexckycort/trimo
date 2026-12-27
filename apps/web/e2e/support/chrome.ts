import { existsSync } from 'node:fs'

const CHROME_PATHS = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/opt/google/chrome/chrome',
] as const

export const chromeExecutable = (
  override: string | undefined,
  exists: (path: string) => boolean = existsSync
) => override ?? CHROME_PATHS.find(exists) ?? CHROME_PATHS[0]
