import { type ExportSettings, type Project, toExportRequest } from '@trimo/core'
import { stabilizationStore } from '@/editor/stabilize/stabilize-store'
import { strings } from '@/i18n/strings'
import { listFiles, removeFile } from '@/storage/opfs'
import { originalSources } from './export-settings'

export async function runExport(
  project: Project,
  settings: ExportSettings,
  signal: AbortSignal,
  onProgress: (fraction: number) => void,
  options: {
    platformCodecsOnly?: boolean
    range?: { startUs: number; endUs: number }
  } = {}
) {
  const request = toExportRequest(
    project,
    settings,
    stabilizationStore.state.uris
  )
  void removeAbandonedExports()
  const [engine, sources] = await Promise.all([
    import('@trimo/web-engine'),
    originalSources(request.timeline),
  ])
  const file = await engine.exportVideo(
    request.timeline,
    sources,
    request.options,
    {
      signal,
      onProgress,
      ...options,
    }
  )
  const base = project.name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').trim()
  return {
    file,
    name: `${base || strings.web.untitled}.${file.name.endsWith('.m4a') ? 'm4a' : 'mp4'}`,
    release: () => engine.releaseExport(file),
  }
}

export type ExportResult = Awaited<ReturnType<typeof runExport>>

const ABANDONED_EXPORT_AGE_MS = 24 * 60 * 60 * 1000

const removeAbandonedExports = async () => {
  const cutoff = Date.now() - ABANDONED_EXPORT_AGE_MS
  const files = await listFiles('exports').catch(() => [])
  await Promise.allSettled(
    files.map(async (handle) => {
      if ((await handle.getFile()).lastModified < cutoff)
        await removeFile(`exports/${handle.name}`)
    })
  )
}

export async function saveExport(result: ExportResult) {
  if (!window.showSaveFilePicker) {
    const url = URL.createObjectURL(result.file)
    const link = document.createElement('a')
    link.href = url
    link.download = result.name
    link.click()
    setTimeout(() => {
      URL.revokeObjectURL(url)
      void result.release().catch(() => undefined)
    }, 60_000)
    return 'downloaded'
  }

  const handle = await window
    .showSaveFilePicker({ suggestedName: result.name })
    .catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError')
        return null
      throw error
    })
  if (!handle) return 'cancelled'
  await result.file.stream().pipeTo(await handle.createWritable())
  return 'saved'
}
