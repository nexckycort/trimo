import {
  addBrandMedia,
  addOverlay,
  type BrandMedia,
  type MediaCategory,
  updateKit,
} from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { pickFiles } from '@/media/import-media'
import { mediaPath } from '@/media/imported-media'
import { probeMedia } from '@/media/probe'
import { readFile, removeFile, writeFile } from '@/storage/opfs'
import { edit, editorStore, select } from '../editor-store'
import { playheadUs } from '../transport'
import { brandMediaPath, updateBrandLibrary } from './brand-store'

export async function importBrandMedia(kitId: string, category: MediaCategory) {
  const files = await pickFiles({ multiple: true, accept: 'image/*' })
  if (files.length === 0) return
  const writes = await Promise.allSettled(
    files.map(async (file): Promise<BrandMedia | null> => {
      const probe = await probeMedia(file)
      if (probe?.kind !== 'image') return null
      const id = crypto.randomUUID()
      const name = mediaPath(id, file).slice('media/'.length)
      const path = brandMediaPath(name)
      await writeFile(path, file).catch(async (error: unknown) => {
        await removeFile(path).catch(() => undefined)
        throw error
      })
      return {
        id,
        file: name,
        category,
        width: probe.width,
        height: probe.height,
      }
    })
  )
  const media = writes.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : []
  )
  if (media.length < files.length) toast.error(strings.webBrand.failed)
  if (media.length === 0) return
  let added = false
  const saved = await updateBrandLibrary((library) =>
    updateKit(library, kitId, (kit) => {
      added = true
      return addBrandMedia(kit, media)
    })
  )
  if (!saved || !added)
    await Promise.allSettled(
      media.map((item) => removeFile(brandMediaPath(item.file)))
    )
}

export async function placeBrandMedia(item: BrandMedia) {
  const projectId = editorStore.state.history.present.id
  const atUs = playheadUs()
  try {
    const file = await readFile(brandMediaPath(item.file))
    if (!file) throw new Error('Missing brand resource')
    const id = crypto.randomUUID()
    const uri = mediaPath(id, file)
    await writeFile(uri, file).catch(async (error: unknown) => {
      await removeFile(uri).catch(() => undefined)
      throw error
    })
    const overlayId = crypto.randomUUID()
    let placed = false
    edit((project) => {
      if (project.id !== projectId) return project
      const next = addOverlay(
        project,
        {
          id,
          uri,
          kind: 'image',
          durationUs: 0,
          width: item.width,
          height: item.height,
        },
        overlayId,
        atUs
      )
      placed = next !== project
      return next
    })
    if (placed) select({ scope: 'overlay', id: overlayId })
    else await removeFile(uri)
  } catch {
    toast.error(strings.webBrand.failed)
  }
}
