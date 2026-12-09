import { createWriteStream } from 'node:fs'
import { rename, unlink } from 'node:fs/promises'

export const writeDownload = async (
  path: string,
  chunks: AsyncIterable<Uint8Array>
) => {
  const part = `${path}.part`
  const output = createWriteStream(part, { flags: 'w' })
  try {
    for await (const chunk of chunks)
      if (!output.write(chunk))
        await new Promise<void>((resolve) => output.once('drain', resolve))
    output.end()
    await new Promise<void>((resolve, reject) =>
      output.once('close', resolve).once('error', reject)
    )
    await rename(part, path)
  } catch (error) {
    await unlink(part).catch(() => undefined)
    throw error
  }
}
