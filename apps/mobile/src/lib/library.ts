import { type Asset, orphanedAssets } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { rebaseDocumentUris } from './document-uris'
import { deleteMediaFiles } from './media-cleanup'

export const projectsDir = () => libraryDir('projects')

export const templatesDir = () => libraryDir('templates')

export const lookPresetsFile = () =>
  new File(Paths.document, 'look-presets.json')

export const textTemplatesFile = () =>
  new File(Paths.document, 'text-templates.json')

export const fontsDir = () => libraryDir('fonts')

export const fontLibraryFile = () => new File(Paths.document, 'my-fonts.json')

export const filesIn = (dir: Directory) =>
  dir.list().filter((entry): entry is File => entry instanceof File)

export const readLibraryFile = async (file: File) =>
  rebaseDocumentUris(await file.text(), Paths.document.uri)

export const deleteUnreferencedMedia = async (
  assets: readonly Pick<Asset, 'id' | 'uri'>[],
  ownFiles: readonly File[]
) => {
  if (assets.length === 0) return
  const own = new Set(ownFiles.map((file) => file.uri))
  const others = await Promise.all(
    [
      ...filesIn(projectsDir()),
      ...filesIn(templatesDir()),
      lookPresetsFile(),
      fontLibraryFile(),
    ]
      .filter((file) => file.exists && !own.has(file.uri))
      .map((file) => file.text())
  )
  deleteMediaFiles(orphanedAssets(assets, others))
}

export const mediaDir = () => libraryDir('media')
export const proxiesDir = () => libraryDir('proxies')
export const lutsDir = () => libraryDir('luts')

export const libraryDir = (name: string) => {
  const dir = new Directory(Paths.document, name)
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}
