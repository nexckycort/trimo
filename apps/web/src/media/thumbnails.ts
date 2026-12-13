import {
  type Asset,
  decodeProjectSummary,
  type ProjectSummary,
} from '@trimo/core'
import { registerHevc } from '@trimo/web-engine'
import { proxyPath, thumbnailPath } from '@/projects/project-storage'
import { coverOf, type IndexEntry } from '@/projects/projects-index'
import { projectPath, updateIndex } from '@/projects/projects-store'
import { readFile, readText, writeFile } from '@/storage/opfs'

const WIDTH = 480
const HEIGHT = 270

export const refreshThumbnails = (projects: readonly IndexEntry[]) =>
  projects
    .filter(
      (entry) =>
        entry.cover !== null &&
        entry.cover !== entry.thumbnailOf &&
        !queued.has(`${entry.id}@${entry.cover}`)
    )
    .forEach((entry) => {
      const key = `${entry.id}@${entry.cover}`
      queued.add(key)
      pending = pending.then(() =>
        makeThumbnail(entry.id).then(
          () => queued.delete(key),
          () => undefined
        )
      )
    })

const queued = new Set<string>()
let pending: Promise<unknown> = Promise.resolve()

const makeThumbnail = async (projectId: string) => {
  const decoded = decodeProjectSummary(
    (await readText(projectPath(projectId))) ?? ''
  )
  if (decoded._tag !== 'Ok') return
  const summary = decoded.summary
  const cover = await renderCover(summary)
  if (!cover) return
  await writeFile(thumbnailPath(projectId), cover)
  await updateIndex(projectId, (entry) =>
    entry
      ? {
          ...entry,
          thumbnail: thumbnailPath(projectId),
          thumbnailOf: coverOf(summary),
        }
      : null
  )
}

export const renderCover = async (
  project: Pick<ProjectSummary, 'clips' | 'assets'>
) => {
  const clip = project.clips[0]
  const asset = clip && project.assets[clip.assetId]
  if (!clip || !asset) return null
  return renderFrame(asset, clip.inUs)
}

export const renderFrame = async (
  asset: Pick<Asset, 'id' | 'uri' | 'kind'>,
  atUs: number,
  size = { width: WIDTH, height: HEIGHT }
) => {
  const proxy = await readFile(proxyPath(asset.id))
  const source =
    (proxy && proxy.size > 0 ? proxy : null) ?? (await readFile(asset.uri))
  if (!source) return null
  const image =
    asset.kind === 'image'
      ? await createImageBitmap(source)
      : await videoFrame(source, atUs, size.width)
  if (!image) return null
  const canvas = new OffscreenCanvas(size.width, size.height)
  const context = canvas.getContext('2d')
  if (!context) return null
  const scale = Math.max(size.width / image.width, size.height / image.height)
  context.drawImage(
    image,
    (size.width - image.width * scale) / 2,
    (size.height - image.height * scale) / 2,
    image.width * scale,
    image.height * scale
  )
  if (image instanceof ImageBitmap) image.close()
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.8 })
}

const videoFrame = async (source: Blob, atUs: number, width: number) => {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } =
    await import('mediabunny')
  await registerHevc()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(source),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return null
    const sink = new CanvasSink(track, { width, poolSize: 1 })
    const first = await track.getFirstTimestamp()
    return (await sink.getCanvas(Math.max(first, atUs / 1_000_000)))?.canvas
  } finally {
    input.dispose()
  }
}
