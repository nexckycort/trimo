import {
  type Asset,
  decodeProjectSummary,
  type ProjectSummary,
} from '@trimo/core'
import { proxyPath, thumbnailPath } from '@/projects/project-storage'
import {
  coverOf,
  type IndexEntry,
  needsThumbnail,
} from '@/projects/projects-index'
import { projectPath, updateIndex } from '@/projects/projects-store'
import { readFile, readText, writeFile } from '@/storage/opfs'
import { videoFrame } from './video-frame'

const WIDTH = 480
const HEIGHT = 270

export const refreshThumbnails = (projects: readonly IndexEntry[]) =>
  projects
    .filter(
      (entry) =>
        needsThumbnail(entry) && !queued.has(`${entry.id}@${entry.cover}`)
    )
    .forEach((entry) => {
      const key = `${entry.id}@${entry.cover}`
      queued.add(key)
      pending = pending.then(async () => {
        await makeThumbnail(entry.id).catch(() => undefined)
        queued.delete(key)
      })
    })

const queued = new Set<string>()
let pending: Promise<void> = Promise.resolve()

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
    entry?.cover === coverOf(summary)
      ? {
          ...entry,
          thumbnail: thumbnailPath(projectId),
          thumbnailOf: coverOf(summary),
        }
      : (entry ?? null)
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
