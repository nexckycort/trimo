import { type Asset, readAhead, unreferenced } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { rebaseDocumentUris } from './document-uris'
import { deleteMediaFiles } from './media-cleanup'
import { storedFilesIn } from './stored-files'
import { timeSlices } from './time-slices'

export const projectsDir = () => libraryDir('projects')

export const templatesDir = () => libraryDir('templates')

export const lookPresetsFile = () =>
  new File(Paths.document, 'look-presets.json')

export const textTemplatesFile = () =>
  new File(Paths.document, 'text-templates.json')

export const fontsDir = () => libraryDir('fonts')

export const fontLibraryFile = () => new File(Paths.document, 'my-fonts.json')

export const readLibraryFile = async (file: File) =>
  rebaseDocumentUris(await file.text(), Paths.document.uri)

export const deleteUnreferencedMedia = async (
  assets: readonly Pick<Asset, 'id' | 'uri'>[],
  ownProjectId?: string
) => {
  if (assets.length === 0) return
  const [projects, templates] = await Promise.all([
    storedFilesIn(projectsDir()),
    storedFilesIn(templatesDir()),
  ])
  const orphaned = await unreferenced(
    assets.map((asset) => asset.id),
    readAhead([
      ...projects
        .filter(
          ({ name }) => !ownProjectId || !name.startsWith(`${ownProjectId}.`)
        )
        .map((file) => () => file.open().text()),
      ...templates.map((file) => () => file.open().text()),
      ...[lookPresetsFile(), fontLibraryFile()]
        .filter((file) => file.exists)
        .map((file) => () => file.text()),
    ]),
    timeSlices()
  )
  await deleteMediaFiles(assets.filter((asset) => orphaned?.has(asset.id)))
}

export const mediaDir = () => libraryDir('media')
export const proxiesDir = () => libraryDir('proxies')
export const lutsDir = () => libraryDir('luts')

export const libraryDir = (name: string) => {
  const dir = new Directory(Paths.document, name)
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}
