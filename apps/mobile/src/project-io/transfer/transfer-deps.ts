import { locateMedia } from '@trimo/core'
import Constants from 'expo-constants'
import { Paths, Directory, File } from 'expo-file-system'
import { Platform } from 'react-native'
import { TrimoTransfer } from 'trimo-transfer'
import { importProjectFromStaging, importProjectOnce } from '../import-project'
import { storedTag } from '../media-tag'
import { packProject, prepareShare } from '../share-project'
import type { TransferHostDependencies } from './transfer-host'

const stagingRoot = new Directory(Paths.cache, 'transfer-incoming')

export const createTransferDependencies = (
  onEvent: TransferHostDependencies['onEvent']
): TransferHostDependencies => ({
  info: () => ({
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    appVersion: Constants.expoConfig?.version ?? '0.0.0',
  }),
  videoDecoders: () => TrimoTransfer.videoDecoders(),
  freeBytes: () => Paths.availableDiskSpace,
  fileSize: (uri) => {
    const file = new File(uri)
    return file.exists ? file.size : 0
  },
  storedTag,
  isInLibrary: async (file) => {
    const found = await locateMedia(
      {
        path: file.path,
        uri: new File(Paths.document, ...file.path.split('/')).uri,
      },
      { incoming: async () => file.tag ?? null, stored: storedTag }
    )
    return found !== null && !found.missing
  },
  deleteFile: (uri) => {
    const file = new File(uri)
    if (file.exists) file.delete()
  },
  writeText: async (uri, text) => {
    const file = new File(uri)
    if (!file.parentDirectory.exists)
      file.parentDirectory.create({ intermediates: true, idempotent: true })
    await file.write(text)
  },
  stagingUri: (id, path) => {
    const directory = stagingDirectory(id)
    return new File(directory, ...path.split('/')).uri
  },
  removeStaging: async (id) => {
    const directory = stagingDirectory(id)
    if (directory.exists) directory.delete()
  },
  serveFile: (key, uri, contentType, downloadName) =>
    TrimoTransfer.serveFile(key, uri, contentType, downloadName),
  acceptFile: (key, uri, bytes) => TrimoTransfer.acceptFile(key, uri, bytes),
  removeFiles: (prefix) => TrimoTransfer.removeFiles(prefix),
  prepareShare,
  packArchive: packProject,
  importStaged: (id, manifest) =>
    importProjectFromStaging({
      staging: stagingDirectory(id),
      files: manifest.files.map((file) => file.path),
      manifest: JSON.stringify(manifest.archive),
      described: manifest.files,
    }),
  importArchive: importProjectOnce,
  onEvent,
})

export const removeTransferStaging = () => {
  if (stagingRoot.exists) stagingRoot.delete()
}

const stagingDirectory = (id: string) => {
  const directory = new Directory(stagingRoot, id)
  if (!directory.exists)
    directory.create({ intermediates: true, idempotent: true })
  return directory
}
