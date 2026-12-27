import {
  ARCHIVE_EXTENSION,
  ARCHIVE_MANIFEST,
  ARCHIVE_MIME_TYPE,
  ARCHIVE_PROJECT,
  toProjectArchive,
} from '@trimo/core'
import { writeZip, type ZipInput } from '@trimo/core/project-zip'
import { exportBaseName } from '@/export/export-files'
import { loadProject } from '@/projects/project-storage'
import { directory, readFile } from '@/storage/opfs'
import { version } from '../../package.json'
import { downloadBlob, pick } from './download'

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
  const name = `${exportBaseName(loaded.project.name, 'Trimo')}.${ARCHIVE_EXTENSION}`
  const target = await saveTarget(name)
  if (!target) return 'Cancelled'
  const total = inputs.reduce((sum, input) => sum + input.blob.size, 0)
  const writable = await target.handle.createWritable()
  await writeZip(
    (position, data) => writable.write({ type: 'write', position, data }),
    inputs,
    now,
    (bytes) => onProgress(bytes / Math.max(total, 1))
  ).catch(async (error: unknown) => {
    await writable.abort().catch(() => undefined)
    throw error
  })
  await writable.close()
  if (target.download) downloadBlob(await target.handle.getFile(), name)
  return 'Ok'
}

const saveTarget = async (name: string) => {
  if ('showSaveFilePicker' in window) {
    const handle = await pick(() =>
      window.showSaveFilePicker!({
        suggestedName: name,
        types: [
          {
            description: 'Trimo',
            accept: { [ARCHIVE_MIME_TYPE]: [`.${ARCHIVE_EXTENSION}`] },
          },
        ],
      })
    )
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
