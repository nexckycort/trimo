import {
  type ExportSettings,
  exportKind,
  type Project,
  toExportRequest,
} from '@trimo/core'
import type { ExportFormat as EngineFormat } from '@trimo/web-engine'
import { stabilizationStore } from '@/editor/stabilize/stabilize-store'
import { strings } from '@/i18n/strings'
import { listFiles, removeFile } from '@/storage/opfs'
import {
  containerMime,
  type ExportContainer,
  type ExportFile,
  exportBaseName,
  fcpxmlFile,
  subtitleFiles,
} from './export-files'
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
  const base = exportBaseName(project.name, strings.web.untitled)
  const sidecars = subtitleFiles(
    project,
    settings.subtitles,
    base,
    options.range
  )
  if (exportKind(settings) === 'fcpxml') {
    const main = fcpxmlFile(project, base)
    onProgress(1)
    return {
      file: main.file,
      name: main.name,
      container: 'fcpxml' as ExportContainer,
      mime: main.mime,
      sidecars,
      loudness: undefined,
      release: () => Promise.resolve(),
    }
  }
  const request = toExportRequest(
    project,
    settings,
    stabilizationStore.state.uris,
    options.range && options.range.endUs - options.range.startUs
  )
  void removeAbandonedExports()
  const [engine, sources] = await Promise.all([
    import('@trimo/web-engine'),
    originalSources(request.timeline),
  ])
  let format: EngineFormat | undefined
  const file = await engine.exportVideo(
    request.timeline,
    sources,
    request.options,
    {
      signal,
      onProgress,
      ...options,
      onFormat: (value) => {
        format = value
      },
    }
  )
  const container: ExportContainer = format?.container ?? 'mp4'
  return {
    file,
    name: `${base}.${container}`,
    container,
    mime: containerMime(container),
    sidecars,
    loudness: format?.loudness,
    release: () => engine.releaseExport(file),
  }
}

export type ProjectExport = Awaited<ReturnType<typeof runExport>>

export type ExportResult = {
  file: Blob
  name: string
  release: () => Promise<void>
  sidecars?: readonly ExportFile[]
}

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

const sidecarsOf = (result: ExportResult) => result.sidecars ?? []

const outputs = (result: ExportResult): ExportFile[] => [
  { name: result.name, file: result.file, mime: result.file.type },
  ...sidecarsOf(result),
]

export async function saveExport(result: ExportResult) {
  const extra = sidecarsOf(result).length > 0
  if (extra && window.showDirectoryPicker) return saveToFolder(result)
  if (!window.showSaveFilePicker || extra) return download(result)
  const handle = await pick(() =>
    window.showSaveFilePicker!({ suggestedName: result.name })
  )
  if (!handle) return 'cancelled'
  await result.file.stream().pipeTo(await handle.createWritable())
  return 'saved'
}

const pick = <T>(open: () => Promise<T>) =>
  open().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'AbortError')
      return null
    throw error
  })

async function saveToFolder(result: ExportResult) {
  const folder = await pick(() =>
    window.showDirectoryPicker!({ mode: 'readwrite' })
  )
  if (!folder) return 'cancelled'
  await Promise.all(
    outputs(result).map(async (output) => {
      const handle = await folder.getFileHandle(output.name, { create: true })
      await output.file.stream().pipeTo(await handle.createWritable())
    })
  )
  return 'saved'
}

const download = (result: ExportResult) => {
  outputs(result).forEach((output) => {
    const url = URL.createObjectURL(output.file)
    const link = document.createElement('a')
    link.href = url
    link.download = output.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  })
  setTimeout(() => void result.release().catch(() => undefined), 60_000)
  return 'downloaded'
}
