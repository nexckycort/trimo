import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  fromProjectArchive,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { adoptFonts } from '@/editor/text/my-fonts-store'
import { busyWhile } from '@/lib/busy'
import { projectExists, saveProject } from '@/lib/project-storage'
import { type ArchiveFailure, archiveFailure } from './archive-errors'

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
  const started = importProject(uri).finally(() => {
    running.delete(uri)
    TrimoEngine.traceEnd('import')
  })
  running.set(uri, started)
  return started
}

const importProject = async (uri: string): Promise<ImportResult> => {
  const staging = new Directory(Paths.cache, 'import-staging')
  const files = await TrimoEngine.unpackArchive(uri, staging.uri).catch(
    archiveFailure
  )
  if (!Array.isArray(files)) return files
  const result = await importProjectFromStaging({ staging, files })
  deleteReceivedCopy(uri)
  return result
}

export const importProjectFromStaging = async (input: {
  staging: Directory
  files: readonly string[]
  manifest?: string
}): Promise<ImportResult> => {
  const read = (name: string) =>
    input.files.includes(name) ? new File(input.staging, name).text() : null
  const imported = fromProjectArchive({
    manifest: input.manifest ?? (await read(ARCHIVE_MANIFEST)),
    project: await read(ARCHIVE_PROJECT),
    files: input.files,
    mediaDirUri: documentDir('media').uri,
    lutDirUri: documentDir('luts').uri,
    fontDirUri: documentDir('fonts').uri,
    isTaken: projectExists,
    newId: randomUUID,
    now: Date.now(),
  })
  if (imported._tag === 'Ok') {
    await Promise.all(
      imported.media
        .filter((entry) => !new File(entry.uri).exists)
        .map((entry) =>
          new File(input.staging, entry.path).move(new File(entry.uri))
        )
    )
    await saveProject(imported.project)
    await adoptFonts(imported.project)
  }
  input.staging.delete()
  return imported._tag === 'Ok'
    ? { _tag: 'Ok', id: imported.project.id }
    : imported
}

const documentDir = (name: string) => {
  const dir = new Directory(Paths.document, name)
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

const deleteReceivedCopy = (uri: string) => {
  const iosInbox = new Directory(Paths.document, 'Inbox').uri
  const pickerCache = Paths.cache.uri
  if (![iosInbox, pickerCache].some((dir) => uri.startsWith(dir))) return
  const file = new File(uri)
  if (file.exists) file.delete()
}
