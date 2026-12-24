import {
  ARCHIVE_MANIFEST,
  ARCHIVE_MIME_TYPE,
  ARCHIVE_PROJECT,
  type Project,
  type ProjectArchive,
  toProjectArchive,
} from '@trimo/core'
import Constants from 'expo-constants'
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { strings } from '@/i18n/strings'
import { appVersion } from '@/lib/app-version'
import { loadProject } from '@/lib/project-storage'

export const ARCHIVE_UTI = 'com.vornway.trimo.project'

export type PreparedShare = {
  name: string
  project: Project
  archive: ProjectArchive
  bytes: number
}

export const prepareShare = async (
  id: string
): Promise<PreparedShare | null> => {
  const loaded = await loadProject(id)
  if (loaded._tag !== 'Ok') return null
  const packed = toProjectArchive(loaded.project, {
    appVersion: appVersion(Constants.expoConfig, Platform.OS) ?? '0.0.0',
    now: Date.now(),
  })
  const files = await TrimoEngine.mediaFiles?.(
    packed.media.map((entry) => entry.uri)
  )
  const archive = {
    ...packed,
    media: packed.media.map((entry, index) => ({
      ...entry,
      uri: files?.[index] ?? entry.uri,
    })),
  }
  return {
    name: loaded.project.name,
    project: loaded.project,
    archive,
    bytes: archive.media.reduce(
      (total, entry) => total + new File(entry.uri).size,
      0
    ),
  }
}

export const packProject = async (prepared: PreparedShare) => {
  const staging = new Directory(Paths.cache, 'archive-staging')
  if (staging.exists) staging.delete()
  staging.create({ intermediates: true })
  const manifest = new File(staging, ARCHIVE_MANIFEST)
  const project = new File(staging, ARCHIVE_PROJECT)
  await manifest.write(prepared.archive.manifest)
  await project.write(prepared.archive.project)
  return TrimoEngine.packArchive(
    [
      { path: ARCHIVE_MANIFEST, uri: manifest.uri },
      { path: ARCHIVE_PROJECT, uri: project.uri },
      ...prepared.archive.media,
    ],
    prepared.name
  ).finally(() => staging.delete())
}

export const shareArchive = (fileUri: string) =>
  Sharing.shareAsync(fileUri, {
    mimeType: ARCHIVE_MIME_TYPE,
    UTI: ARCHIVE_UTI,
    dialogTitle: strings.projectFile.shareTitle,
  })
