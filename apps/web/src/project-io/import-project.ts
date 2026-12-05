import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  fromProjectArchive,
} from '@trimo/core'
import { MEDIA_DIR, saveProject } from '@/projects/project-storage'
import { loadProjects, projectsStore } from '@/projects/projects-store'
import { fileExists, requestPersistence, writeFile } from '@/storage/opfs'
import { entryStream, entryText, readZipEntries } from './zip-reader'

export type ImportResult =
  | { _tag: 'Ok'; id: string }
  | { _tag: 'NotAProject' }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion' }
  | { _tag: 'NoSpace' }
  | { _tag: 'Failed' }

export const importProjectArchive = async (
  archive: File
): Promise<ImportResult> => {
  const entries = await readZipEntries(archive).catch(() => null)
  if (!entries) return { _tag: 'NotAProject' }
  const byName = new Map(entries.map((entry) => [entry.name, entry]))
  const text = (name: string) => {
    const entry = byName.get(name)
    return entry ? entryText(archive, entry).catch(() => null) : null
  }
  const [manifest, project] = await Promise.all([
    text(ARCHIVE_MANIFEST),
    text(ARCHIVE_PROJECT),
    loadProjects(),
  ])
  const imported = fromProjectArchive({
    manifest,
    project,
    files: entries.map((entry) => entry.name),
    mediaDirUri: MEDIA_DIR,
    lutDirUri: 'luts',
    isTaken: (id) =>
      projectsStore.state.projects.some((entry) => entry.id === id),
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
  const needed = missing.reduce(
    (total, media) => total + (byName.get(media.path)?.size ?? 0),
    0
  )
  const estimate = await navigator.storage.estimate()
  if ((estimate.quota ?? Infinity) - (estimate.usage ?? 0) < needed)
    return { _tag: 'NoSpace' }
  void requestPersistence()
  const copied = await Promise.all(
    missing.map(async (media) => {
      const entry = byName.get(media.path)
      if (!entry) return false
      return writeFile(media.uri, await entryStream(archive, entry)).then(
        () => true,
        () => false
      )
    })
  )
  if (copied.includes(false)) return { _tag: 'Failed' }
  await saveProject(imported.project)
  return { _tag: 'Ok', id: imported.project.id }
}
