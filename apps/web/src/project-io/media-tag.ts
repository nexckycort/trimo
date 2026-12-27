import { contentTag, sampleRanges } from '@trimo/core'
import { readFile } from '@/storage/opfs'

export const sampledTag = async (
  bytes: number,
  samples: readonly ArrayBuffer[]
) =>
  contentTag(
    bytes,
    await crypto.subtle.digest(
      'SHA-256',
      await new Blob([...samples]).arrayBuffer()
    )
  )

export const mediaTag = async (file: Blob) =>
  sampledTag(
    file.size,
    await Promise.all(
      sampleRanges(file.size).map((range) =>
        file.slice(range.start, range.end).arrayBuffer()
      )
    )
  )

export const storedTag = async (path: string) => {
  const file = await readFile(path)
  return file && mediaTag(file)
}
