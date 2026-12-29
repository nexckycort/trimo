import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  type ArchiveEntry,
  fromProjectArchive,
  type MediaTags,
  planArchiveMedia,
} from '@trimo/core'
import { entryStream, entryText, readZipEntries } from '@trimo/core/project-zip'
import { forgetMedia } from '@/media/media-store'
import { adoptFonts, FONTS_DIR } from '@/projects/font-library-storage'
import { LUTS_DIR, MEDIA_DIR, saveProject } from '@/projects/project-storage'
import { projectIdOf } from '@/projects/projects-index'
import { PROJECTS_DIR } from '@/projects/projects-store'
import {
  listFiles,
  readFile,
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
    sizes: new Map(entries.map((entry) => [entry.name, entry.size])),
    needsSpace: true,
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
  sizes: ReadonlyMap<string, number>
  tags?: MediaTags
  needsSpace?: boolean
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
    files: [...input.sizes.keys()],
    mediaDirUri: MEDIA_DIR,
    lutDirUri: LUTS_DIR,
    fontDirUri: FONTS_DIR,
    isTaken: (id) => taken.has(id),
    newId: () => crypto.randomUUID(),
    now: Date.now(),
  })
  if (imported._tag !== 'Ok') return imported
  const bytesOf = (path: string) => input.sizes.get(path) ?? 0
  const {
    project,
    missing,
    media: placed,
  } = await planArchiveMedia(imported, input.tags ?? sizeTags(bytesOf))
  if (input.needsSpace) {
    const needed = missing.reduce(
      (total, media) => total + bytesOf(media.path),
      0
    )
    const estimate = await navigator.storage.estimate()
    if ((estimate.quota ?? Infinity) - (estimate.usage ?? 0) < needed)
      return { _tag: 'NoSpace' }
  }
  input.signal?.throwIfAborted()
  void requestPersistence()
  const copied = await Promise.all(missing.map((media) => input.place(media)))
  if (copied.includes(false) || !(await areStored(placed, bytesOf))) {
    await Promise.all(missing.map((media) => removeFile(media.uri)))
    return { _tag: 'Failed' }
  }
  const replaced = new Set(missing.map((media) => media.uri))
  forgetMedia(
    Object.values(project.assets)
      .filter((asset) => replaced.has(asset.uri))
      .map((asset) => asset.id)
  )
  await saveProject(project)
  await adoptFonts(project)
  return { _tag: 'Ok', id: project.id }
}

const sizeTags = (bytesOf: (path: string) => number): MediaTags => ({
  incoming: async (path) => `${bytesOf(path)}`,
  stored: async (uri) => {
    const file = await readFile(uri)
    return file && `${file.size}`
  },
})

const areStored = async (
  media: readonly ArchiveEntry[],
  bytesOf: (path: string) => number
) =>
  (
    await Promise.all(
      media.map(
        async (entry) =>
          (await readFile(entry.uri))?.size === bytesOf(entry.path)
      )
    )
  ).every(Boolean)
