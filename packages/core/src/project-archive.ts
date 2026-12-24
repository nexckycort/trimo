import { Option, Schema } from 'effect'
import { usedFonts } from './font-library.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Asset, Project } from './project.ts'
import { pruneAssets } from './timeline.ts'

export const ARCHIVE_EXTENSION = 'trimo'
export const ARCHIVE_MIME_TYPE = 'application/vnd.trimo.project'
export const ARCHIVE_FORMAT_VERSION = 1
export const ARCHIVE_MANIFEST = 'manifest.json'
export const ARCHIVE_PROJECT = 'project.json'
export const LARGE_ARCHIVE_BYTES = 2_000_000_000

export const ArchiveManifest = Schema.Struct({
  format: Schema.Literal('trimo-project'),
  formatVersion: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  appVersion: Schema.String,
  createdAt: Schema.Number,
})
export type ArchiveManifest = typeof ArchiveManifest.Type

export type ArchiveEntry = { path: string; uri: string }

export type ProjectArchive = {
  manifest: string
  project: string
  media: ArchiveEntry[]
}

export type ImportedArchive =
  | { _tag: 'Ok'; project: Project; media: ArchiveEntry[] }
  | { _tag: 'NotAProject' }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion' }

export const toProjectArchive = (
  project: Project,
  info: { appVersion: string; now: number }
): ProjectArchive => {
  const pruned = pruneAssets(project)
  const assets = Object.values(pruned.assets).map((asset) => ({
    asset,
    path: `${MEDIA_DIR}${archiveMediaName(asset)}`,
  }))
  const luts = Object.values(pruned.luts ?? {}).map((lut) => ({
    lut,
    path: lutPath(lut.id),
  }))
  const fonts = usedFonts(pruned).map((font) => ({
    font,
    path: `${FONT_DIR}${font.id}${archiveExtension(font.uri)}`,
  }))
  return {
    manifest: JSON.stringify({
      format: 'trimo-project',
      formatVersion: ARCHIVE_FORMAT_VERSION,
      appVersion: info.appVersion,
      createdAt: info.now,
    } satisfies ArchiveManifest),
    project: encodeProject({
      ...pruned,
      assets: Object.fromEntries(
        assets.map((entry) => [
          entry.asset.id,
          { ...entry.asset, uri: entry.path },
        ])
      ),
      ...(pruned.luts && {
        luts: Object.fromEntries(
          luts.map((entry) => [entry.lut.id, { ...entry.lut, uri: entry.path }])
        ),
      }),
      ...(pruned.fonts && {
        fonts: Object.fromEntries(
          fonts.map((entry) => [
            entry.font.id,
            { ...entry.font, uri: entry.path },
          ])
        ),
      }),
    }),
    media: [
      ...assets.map((entry) => ({ path: entry.path, uri: entry.asset.uri })),
      ...luts.map((entry) => ({ path: entry.path, uri: entry.lut.uri })),
      ...fonts.map((entry) => ({ path: entry.path, uri: entry.font.uri })),
    ],
  }
}

export const fromProjectArchive = (input: {
  manifest: string | null
  project: string | null
  files: readonly string[]
  mediaDirUri: string
  lutDirUri: string
  fontDirUri: string
  isTaken: (id: string) => boolean
  newId: () => string
  now: number
}): ImportedArchive => {
  const decoded = decodeProjectArchive(input)
  if (decoded._tag === 'FromNewerVersion') return { _tag: 'FromNewerVersion' }
  if (decoded._tag !== 'Ok') return decoded
  const project = decoded.project
  const assets = Object.values(project.assets)
  const luts = Object.values(project.luts ?? {})
  const mediaDir = input.mediaDirUri.replace(/\/+$/, '')
  const lutDir = input.lutDirUri.replace(/\/+$/, '')
  const located = assets.map((asset) => ({
    asset,
    uri: `${mediaDir}/${asset.uri.slice(MEDIA_DIR.length)}`,
  }))
  const locatedLuts = luts.map((lut) => ({
    lut,
    uri: `${lutDir}/${lut.uri.slice(LUT_DIR.length)}`,
  }))
  const fontDir = input.fontDirUri.replace(/\/+$/, '')
  const locatedFonts = Object.values(project.fonts ?? {}).map((font) => ({
    font,
    uri: `${fontDir}/${font.uri.slice(FONT_DIR.length)}`,
  }))
  return {
    _tag: 'Ok',
    project: {
      ...project,
      id: input.isTaken(project.id) ? input.newId() : project.id,
      updatedAt: input.now,
      assets: Object.fromEntries(
        located.map((entry) => [
          entry.asset.id,
          { ...entry.asset, uri: entry.uri },
        ])
      ),
      ...(project.luts && {
        luts: Object.fromEntries(
          locatedLuts.map((entry) => [
            entry.lut.id,
            { ...entry.lut, uri: entry.uri },
          ])
        ),
      }),
      ...(project.fonts && {
        fonts: Object.fromEntries(
          locatedFonts.map((entry) => [
            entry.font.id,
            { ...entry.font, uri: entry.uri },
          ])
        ),
      }),
    },
    media: [
      ...located.map((entry) => ({ path: entry.asset.uri, uri: entry.uri })),
      ...locatedLuts.map((entry) => ({ path: entry.lut.uri, uri: entry.uri })),
      ...locatedFonts.map((entry) => ({
        path: entry.font.uri,
        uri: entry.uri,
      })),
    ],
  }
}

export const decodeProjectArchive = (input: {
  manifest: string | null
  project: string | null
  files: readonly string[]
}) => {
  const manifest = decodeManifest(input.manifest ?? '')
  if (Option.isNone(manifest) || input.project === null)
    return { _tag: 'NotAProject' } as const
  if (manifest.value.formatVersion > ARCHIVE_FORMAT_VERSION)
    return {
      _tag: 'FromNewerVersion',
      version: manifest.value.formatVersion,
      archive: true,
    } as const
  const decoded = decodeProject(input.project)
  if (decoded._tag !== 'Ok') return decoded
  const files = new Set(input.files)
  if (
    !Object.values(decoded.project.assets).every((asset) =>
      isPacked(asset, MEDIA_DIR, files)
    ) ||
    !Object.values(decoded.project.luts ?? {}).every((lut) =>
      isPackedLut(lut, files)
    ) ||
    !Object.values(decoded.project.fonts ?? {}).every((font) =>
      isPacked(font, FONT_DIR, files)
    )
  )
    return { _tag: 'Corrupt' } as const
  return decoded
}

const MEDIA_DIR = 'media/'

const LUT_DIR = 'luts/'

const FONT_DIR = 'fonts/'

const lutPath = (id: string) => `${LUT_DIR}${id}.cube`

const SAFE_ID = /^[A-Za-z0-9_-]+$/

export const isSafeArchiveId = (id: string) => SAFE_ID.test(id)

export const archiveExtension = (uri: string) => {
  const name = uri.split(/[?#]/)[0]!.split('/').at(-1) ?? ''
  const match = /\.[A-Za-z0-9]{1,8}$/.exec(name)
  return match ? match[0].toLowerCase() : ''
}

const GALLERY_EXTENSIONS = { video: '.mp4', image: '.jpg', audio: '.m4a' }

const isPhotosUri = (uri: string) => uri.startsWith('ph://')

export const isGalleryUri = (uri: string) =>
  uri.startsWith('content://') || isPhotosUri(uri)

export const archiveMediaName = (asset: Pick<Asset, 'id' | 'uri' | 'kind'>) =>
  `${asset.id}${mediaExtension(asset)}`

const mediaExtension = (asset: Pick<Asset, 'uri' | 'kind'>) => {
  if (isPhotosUri(asset.uri)) return '.mov'
  if (isGalleryUri(asset.uri)) return GALLERY_EXTENSIONS[asset.kind]
  return archiveExtension(asset.uri)
}

const decodeManifest = Schema.decodeUnknownOption(
  Schema.fromJsonString(ArchiveManifest)
)

const isPacked = (
  item: { id: string; uri: string },
  dir: string,
  files: ReadonlySet<string>
) =>
  isSafeArchiveId(item.id) &&
  item.uri === `${dir}${item.id}${archiveExtension(item.uri)}` &&
  files.has(item.uri)

const isPackedLut = (
  lut: { id: string; uri: string },
  files: ReadonlySet<string>
) =>
  isSafeArchiveId(lut.id) && lut.uri === lutPath(lut.id) && files.has(lut.uri)
