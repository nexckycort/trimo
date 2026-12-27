import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  fromProjectArchive,
} from '@trimo/core'
import { entryStream, entryText, readZipEntries } from '@trimo/core/project-zip'
import { adoptFonts, FONTS_DIR } from '@/projects/font-library-storage'
import { LUTS_DIR, MEDIA_DIR, saveProject } from '@/projects/project-storage'
import { projectIdOf } from '@/projects/projects-index'
import { PROJECTS_DIR } from '@/projects/projects-store'
import {
  fileExists,
  listFiles,
  removeFile,
  requestPersistence,
  writeFile,
} from '@/storage/opfs'

export type ImportResult =
  | { _tag: 'Ok'; id: string }
  | { _tag: 'NotAProject' }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion' }
  | { _tag: 'NoSpace' }
  | { _tag: 'Failed' }

let importing: Promise<unknown> = Promise.resolve()

const MAX_JSON_BYTES = 64 * 1024 * 1024

export const importProjectArchive = async (
  archive: File
): Promise<ImportResult> => {
  const entries = await readZipEntries(archive).catch(() => null)
  if (!entries) return { _tag: 'NotAProject' }
  const byName = new Map(entries.map((entry) => [entry.name, entry]))
  const text = (name: string) => {
    const entry = byName.get(name)
    return entry && entry.size <= MAX_JSON_BYTES
      ? entryText(archive, entry).catch(() => null)
      : null
  }
  const [manifest, project] = await Promise.all([
    text(ARCHIVE_MANIFEST),
    text(ARCHIVE_PROJECT),
  ])
  return importProjectContents({
    manifest,
    project,
    files: entries.map((entry) => entry.name),
    sizes: Object.fromEntries(entries.map((entry) => [entry.name, entry.size])),
    place: async (media) => {
      const entry = byName.get(media.path)
      if (!entry) return false
      return writeFile(media.uri, await entryStream(archive, entry)).then(
        () => true,
        () => false
      )
    },
  })
}

export const importProjectContents = (input: {
  manifest: string | null
  project: string | null
  files: readonly string[]
  sizes?: Record<string, number>
  signal?: AbortSignal
  place: (media: { path: string; uri: string }) => Promise<boolean>
}): Promise<ImportResult> => {
  const imported = importing.then(() => importContents(input))
  importing = imported.catch(() => undefined)
  return imported
}

const importContents = async (
  input: Parameters<typeof importProjectContents>[0]
): Promise<ImportResult> => {
  const projectFiles = await listFiles(PROJECTS_DIR)
  const taken = new Set(projectFiles.map((handle) => projectIdOf(handle.name)))
  const imported = fromProjectArchive({
    manifest: input.manifest,
    project: input.project,
    files: input.files,
    mediaDirUri: MEDIA_DIR,
    lutDirUri: LUTS_DIR,
    fontDirUri: FONTS_DIR,
    isTaken: (id) => taken.has(id),
    newId: () => crypto.randomUUID(),
    now: Date.now(),
  })
  if (imported._tag !== 'Ok') return imported
  const missing = (
    await Promise.all(
      imported.media.map(async (media) =>
        (await fileExists(media.uri)) ? [] : [media]
      )
    )
  ).flat()
  const sizes = input.sizes
  if (sizes) {
    const needed = missing.reduce(
      (total, media) => total + (sizes[media.path] ?? 0),
      0
    )
    const estimate = await navigator.storage.estimate()
    if ((estimate.quota ?? Infinity) - (estimate.usage ?? 0) < needed)
      return { _tag: 'NoSpace' }
  }
  input.signal?.throwIfAborted()
  void requestPersistence()
  const copied = await Promise.all(missing.map((media) => input.place(media)))
  if (copied.includes(false)) {
    await Promise.all(missing.map((media) => removeFile(media.uri)))
    return { _tag: 'Failed' }
  }
  await saveProject(imported.project)
  await adoptFonts(imported.project)
  return { _tag: 'Ok', id: imported.project.id }
}
