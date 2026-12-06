import { homedir } from 'node:os'
import { resolve } from 'node:path'

export const root = resolve(import.meta.dir, '..')
export const output = resolve(
  process.env.TRIMO_DEMO_OUT ?? `${homedir()}/Videos/trimo-demo`
)
export const media = `${output}/media`
export const work = `${output}/work`
export const throttle = 4
export const width = 1920
export const height = 1080
export const exportResolution =
  process.env.TRIMO_DEMO_EXPORT_RESOLUTION === '1080p' ? '1080p' : '4K'
export const exportFile = `${output}/trimo-export-${exportResolution.toLowerCase()}.mp4`
