import { addAssets, type Asset } from '@trimo/core'
import { registerHevc } from '@trimo/web-engine'
import { toast } from 'sonner'
import { edit, editorStore } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import { removeFile, requestPersistence, writeFile } from '@/storage/opfs'
import {
  MEDIA_ACCEPT,
  type MediaProbe,
  mediaPath,
  toAsset,
} from './imported-media'
import { probeMedia } from './probe'

export const importMedia = async (files: readonly File[]) => {
  const assets = await copyMedia(files)
  if (assets.length > 0) edit((project) => addAssets(project, assets))
}

export const copyMedia = async (
  files: readonly File[],
  kind?: Asset['kind']
) => {
  const projectId = editorStore.state.history.present.id
  return forProject(projectId, await storeMedia(files, kind))
}

export const copyVideoSound = async (file: File) => {
  const projectId = editorStore.state.history.present.id
  const probe = await probeMedia(file)
  if (probe?.kind === 'video' && !probe.hasAudio) return 'silent'
  const stored = await storeProbed([{ file, probe }], 'video')
  return (await forProject(projectId, stored))[0] ?? null
}

export const storeMedia = async (
  files: readonly File[],
  kind?: Asset['kind']
) => {
  if (files.length === 0) return []
  await registerHevc()
  return storeProbed(
    await Promise.all(
      files.map(async (file) => ({ file, probe: await probeMedia(file) }))
    ),
    kind
  )
}

const forProject = async (projectId: string, copied: Asset[]) => {
  if (editorStore.state.history.present.id === projectId) return copied
  await Promise.all(copied.map((asset) => removeFile(asset.uri)))
  return []
}

const storeProbed = async (
  entries: readonly { file: File; probe: MediaProbe | null }[],
  kind?: Asset['kind']
) => {
  void requestPersistence()
  const probed = entries.map((entry) => {
    const id = crypto.randomUUID()
    return {
      ...entry,
      asset: toAsset(
        kind && entry.probe?.kind !== kind ? null : entry.probe,
        id,
        mediaPath(id, entry.file)
      ),
    }
  })
  const rejections = new Map<string, string[]>()
  probed
    .filter((entry) => entry.asset === null)
    .forEach((entry) => {
      const hint = rejectionHint(entry.probe, kind)
      rejections.set(hint, [...(rejections.get(hint) ?? []), entry.file.name])
    })
  rejections.forEach((names, hint) =>
    toast.error(strings.media.unsupported(names.join(', ')), {
      description: hint,
    })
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
          (error: unknown) => {
            reportError(error, { area: 'media-import' })
            return removeFile(entry.asset.uri).then(() => [])
          }
        )
      )
    )
  ).flat()
  toast.dismiss(progress)
  if (copied.length < accepted.length) toast.error(strings.media.copyFailed)
  return copied
}

const rejectionHint = (
  probe: MediaProbe | null,
  kind: Asset['kind'] | undefined
) => {
  if (!probe) return strings.media.unsupportedHint
  if (kind && probe.kind !== kind) return strings.media.kindHint[kind]
  if (probe.kind !== 'image' && !probe.canDecode && probe.codec)
    return strings.media.codecHint(probe.codec)
  return strings.media.unsupportedHint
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
