import { listFiles, removeFile } from '@/storage/opfs'

export const STAGING_DIR = 'transfers'
export const STAGING_LOCK = 'trimo-receive'
const ABANDONED_MS = 24 * 60 * 60 * 1000

export const sweepStaging = () =>
  navigator.locks.request(STAGING_LOCK, { ifAvailable: true }, async (lock) => {
    if (!lock) return
    const files = await Promise.all(
      (await listFiles(STAGING_DIR)).map((handle) => handle.getFile())
    )
    await Promise.all(
      files
        .filter((file) => Date.now() - file.lastModified > ABANDONED_MS)
        .map((file) => removeFile(`${STAGING_DIR}/${file.name}`))
    )
  })
