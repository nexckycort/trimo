import { createReadStream, type ReadStream } from 'node:fs'

export const uploadStream = (path: string): ReadStream =>
  createReadStream(path, { highWaterMark: 1_048_576 })
