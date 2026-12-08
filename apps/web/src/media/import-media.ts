import { addImported, type Asset } from '@trimo/core'
import { toast } from 'sonner'
import { edit, editorStore } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { removeFile, requestPersistence, writeFile } from '@/storage/opfs'
import { MEDIA_ACCEPT, mediaPath, toAsset } from './imported-media'
import { probeMedia } from './probe'

export const importMedia = async (files: readonly File[], atUs?: number) => {
  const assets = await copyMedia(files)
  if (assets.length > 0)
    edit((project) =>
      addImported(project, assets, () => crypto.randomUUID(), atUs)
    )
}

export const copyMedia = async (
  files: readonly File[],
  kind?: Asset['kind']
) => {
  if (files.length === 0) return []
  const projectId = editorStore.state.history.present.id
  void requestPersistence()
  const probed = await Promise.all(
    files.map(async (file) => {
      const id = crypto.randomUUID()
      const probe = await probeMedia(file)
      return {
        file,
        asset: toAsset(
          kind && probe?.kind !== kind ? null : probe,
          id,
          mediaPath(id, file)
        ),
      }
    })
  )
  const rejected = probed.filter((entry) => entry.asset === null)
  if (rejected.length > 0)
    toast.error(
      strings.media.unsupported(
        rejected.map((entry) => entry.file.name).join(', ')
      ),
      { description: strings.media.unsupportedHint }
    )
  const accepted = probed.flatMap((entry) =>
    entry.asset ? [{ file: entry.file, asset: entry.asset }] : []
  )
  if (accepted.length === 0) return []
  const progress = toast.loading(strings.media.adding(accepted.length))
  const copied = (
    await Promise.all(
      accepted.map((entry) =>
        writeFile(entry.asset.uri, entry.file.stream()).then(
          () => [entry.asset],
          () => removeFile(entry.asset.uri).then(() => [])
        )
      )
    )
  ).flat()
  toast.dismiss(progress)
  if (copied.length < accepted.length) toast.error(strings.media.copyFailed)
  if (editorStore.state.history.present.id === projectId) return copied
  await Promise.all(copied.map((asset) => removeFile(asset.uri)))
  return []
}

export const pickFiles = (options: { multiple: boolean; accept?: string }) =>
  new Promise<File[]>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = options.accept ?? MEDIA_ACCEPT
    input.multiple = options.multiple
    input.addEventListener('change', () => resolve([...(input.files ?? [])]))
    input.addEventListener('cancel', () => resolve([]))
    input.click()
  })
