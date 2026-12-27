import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  fromProjectArchive,
  planArchiveMedia,
  type TransferFile,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { adoptFonts } from '@/editor/text/my-fonts-store'
import { busyWhile } from '@/lib/busy'
import { fontsDir, mediaDir, lutsDir } from '@/lib/library'
import { projectExists, saveProject } from '@/lib/project-storage'
import { deleteReceivedCopy } from '@/lib/received-files'
import { type ArchiveFailure, archiveFailure } from './archive-errors'
import { storedTag } from './media-tag'

export type ImportResult =
  | { _tag: 'Ok'; id: string }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion' }
  | ArchiveFailure

export const pickProjectFile = async () => {
  const result = await busyWhile(() =>
    DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: Platform.OS !== 'android',
    })
  )
  return result.assets?.[0]?.uri ?? null
}

const running = new Map<string, Promise<ImportResult>>()

export const importProjectOnce = (uri: string) => {
  const current = running.get(uri)
  if (current) return current
  TrimoEngine.traceBegin('import')
  const started = importProject(uri)
    .catch(archiveFailure)
    .finally(() => {
      running.delete(uri)
      TrimoEngine.traceEnd('import')
    })
  running.set(uri, started)
  return started
}

const importProject = async (uri: string): Promise<ImportResult> => {
  const staging = new Directory(Paths.cache, 'import-staging')
  try {
    const files = await TrimoEngine.unpackArchive(uri, staging.uri)
    const result = await importProjectFromStaging({ staging, files })
    deleteReceivedCopy(uri)
    return result
  } finally {
    if (staging.exists) staging.delete()
  }
}

export const importProjectFromStaging = async (input: {
  staging: Directory
  files: readonly string[]
  manifest?: string
  described?: readonly TransferFile[]
}): Promise<ImportResult> => {
  const read = (name: string) =>
    input.files.includes(name) ? new File(input.staging, name).text() : null
  const imported = fromProjectArchive({
    manifest: input.manifest ?? (await read(ARCHIVE_MANIFEST)),
    project: await read(ARCHIVE_PROJECT),
    files: input.files,
    mediaDirUri: mediaDir().uri,
    lutDirUri: lutsDir().uri,
    fontDirUri: fontsDir().uri,
    isTaken: projectExists,
    newId: randomUUID,
    now: Date.now(),
  })
  if (imported._tag !== 'Ok') return imported
  const described = new Map(input.described?.map((file) => [file.path, file]))
  const sizes = new Map(
    imported.media.map((entry) => [
      entry.path,
      described.get(entry.path)?.bytes ??
        new File(input.staging, entry.path).size,
    ])
  )
  const { project, media, missing } = await planArchiveMedia(imported, {
    incoming: async (path) => {
      const staged = new File(input.staging, path)
      return staged.exists && staged.size === sizes.get(path)
        ? storedTag(staged.uri)
        : (described.get(path)?.tag ?? null)
    },
    stored: storedTag,
  })
  await Promise.all(
    missing.map((entry) =>
      new File(input.staging, entry.path).move(new File(entry.uri))
    )
  )
  if (
    media.some((entry) => {
      const file = new File(entry.uri)
      return !file.exists || file.size !== sizes.get(entry.path)
    })
  )
    throw new Error('Imported media is incomplete')
  await saveProject(project)
  await adoptFonts(project)
  return { _tag: 'Ok', id: project.id }
}
