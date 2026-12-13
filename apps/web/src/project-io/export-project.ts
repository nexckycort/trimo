import {
  ARCHIVE_EXTENSION,
  ARCHIVE_MANIFEST,
  ARCHIVE_MIME_TYPE,
  ARCHIVE_PROJECT,
  toProjectArchive,
} from '@trimo/core'
import { writeZip, type ZipInput } from '@trimo/core/project-zip'
import { loadProject } from '@/projects/project-storage'
import { directory, readFile } from '@/storage/opfs'
import { version } from '../../package.json'

export type ExportResult = 'Ok' | 'Cancelled' | 'Failed'

const EXPORTS_DIR = 'exports'

export const exportProject = async (
  id: string,
  onProgress: (fraction: number) => void
): Promise<ExportResult> => {
  const loaded = await loadProject(id)
  if (loaded._tag !== 'Ok') return 'Failed'
  const now = new Date()
  const archive = toProjectArchive(loaded.project, {
    appVersion: version,
    now: now.getTime(),
  })
  const media = await Promise.all(
    archive.media.map(async (entry) => {
      const file = await readFile(entry.uri)
      return file ? { path: entry.path, blob: file } : null
    })
  )
  const inputs: ZipInput[] = [
    { path: ARCHIVE_MANIFEST, blob: new Blob([archive.manifest]) },
    { path: ARCHIVE_PROJECT, blob: new Blob([archive.project]) },
    ...media.filter((entry) => entry !== null),
  ]
  if (inputs.length !== archive.media.length + 2) return 'Failed'
  const name = `${safeName(loaded.project.name)}.${ARCHIVE_EXTENSION}`
  const target = await saveTarget(name)
  if (!target) return 'Cancelled'
  const total = inputs.reduce((sum, input) => sum + input.blob.size, 0)
  const writable = await target.handle.createWritable()
  const written = await writeZip(
    (position, data) => writable.write({ type: 'write', position, data }),
    inputs,
    now,
    (bytes) => onProgress(bytes / Math.max(total, 1))
  ).then(
    () => writable.close().then(() => true),
    () => writable.abort().then(() => false)
  )
  if (!written) return 'Failed'
  if (target.download) await download(target.handle, name)
  return 'Ok'
}

const saveTarget = async (name: string) => {
  if ('showSaveFilePicker' in window) {
    const handle = await window
      .showSaveFilePicker({
        suggestedName: name,
        types: [
          {
            description: 'Trimo',
            accept: { [ARCHIVE_MIME_TYPE]: [`.${ARCHIVE_EXTENSION}`] },
          },
        ],
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError')
          return null
        throw error
      })
    return handle && { handle, download: false }
  }
  await (
    await navigator.storage.getDirectory()
  )
    .removeEntry(EXPORTS_DIR, { recursive: true })
    .catch(() => undefined)
  const handle = await (
    await directory(EXPORTS_DIR)
  ).getFileHandle(name, { create: true })
  return { handle, download: true }
}

const download = async (handle: FileSystemFileHandle, name: string) => {
  const url = URL.createObjectURL(await handle.getFile())
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const safeName = (name: string) =>
  name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').trim() || 'Trimo'
