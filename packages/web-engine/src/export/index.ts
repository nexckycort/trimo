import { type EngineTimeline, type ExportOptions, unrolled } from '@trimo/core'
import { registerHevc } from '../hevc.ts'
import { isStoredLut, lutUrisOf } from '../look/sources.ts'
import { fontUrisOf, isStoredFont } from '../text/stored.ts'
import type {
  ExportEvent,
  ExportFormat,
  ExportJob,
  ExportSources,
} from './protocol.ts'
import { resolveRange, type ExportRange } from './range.ts'

export type { ExportFormat, ExportSources } from './protocol.ts'

type ExportCallbacks = {
  onProgress?: (value: number) => void
  onFormat?: (format: ExportFormat) => void
  signal?: AbortSignal
  platformCodecsOnly?: boolean
  range?: ExportRange
}

export async function exportVideo(
  rolled: EngineTimeline,
  sources: ExportSources,
  options: ExportOptions,
  callbacks: ExportCallbacks = {}
): Promise<File> {
  callbacks.signal?.throwIfAborted()
  const timeline = unrolled(rolled)
  const range = resolveRange(timeline.durationUs, callbacks.range)
  if (!callbacks.platformCodecsOnly) await registerHevc()
  callbacks.signal?.throwIfAborted()
  const lutUris = lutUrisOf(timeline)
  const fontUris = fontUrisOf(timeline)
  const originals = Object.fromEntries(
    [
      ...[...timeline.segments, ...timeline.audio, ...timeline.overlays].map(
        ({ uri }) => uri
      ),
      ...timeline.overlays.flatMap((overlay) => overlay.cutout?.uri ?? []),
      ...lutUris,
      ...fontUris,
    ].map((uri) => {
      const stored =
        (lutUris.has(uri) && isStoredLut(uri)) ||
        (fontUris.has(uri) && isStoredFont(uri))
      if (sources[uri] === undefined && stored) return [uri, uri]
      const source = sources[uri] ?? uri
      return [
        uri,
        typeof source === 'string'
          ? new URL(source, document.baseURI).href
          : source,
      ]
    })
  )
  const job: ExportJob = {
    type: 'export',
    id: crypto.randomUUID(),
    timeline,
    options,
    range,
    sources: originals,
    ...(callbacks.platformCodecsOnly && { platformCodecsOnly: true }),
  }

  const launch = (retry: boolean): Promise<File> =>
    new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL('./export.worker.ts', import.meta.url),
        {
          type: 'module',
        }
      )
      const abort = () => worker.postMessage({ type: 'cancel' }, [])
      const close = () => {
        callbacks.signal?.removeEventListener('abort', abort)
        worker.terminate()
      }
      let progress = 0
      worker.addEventListener(
        'message',
        ({ data }: MessageEvent<ExportEvent>) => {
          if (data.type === 'progress') {
            if (!callbacks.signal?.aborted && data.value > progress) {
              progress = data.value
              callbacks.onProgress?.(progress)
            }
            return
          }
          close()
          if (callbacks.signal?.aborted) {
            const cleanup =
              data.type === 'success'
                ? releaseExport(data.file)
                : Promise.resolve()
            void cleanup.then(() => reject(callbacks.signal?.reason), reject)
            return
          }
          if (data.type === 'error') {
            reject(new Error(data.message))
            return
          }
          resolve(data.file)
          callbacks.onFormat?.(data.format)
          callbacks.onProgress?.(1)
        }
      )
      worker.addEventListener('error', (event) => {
        close()
        if (
          retry &&
          !event.message &&
          !progress &&
          !callbacks.signal?.aborted
        ) {
          resolve(launch(false))
          return
        }
        reject(
          callbacks.signal?.reason ??
            new Error(event.message || 'Export worker stopped unexpectedly')
        )
      })
      worker.addEventListener('messageerror', () => {
        close()
        reject(
          callbacks.signal?.reason ??
            new Error('Could not read export worker response')
        )
      })
      callbacks.signal?.addEventListener('abort', abort, { once: true })
      try {
        worker.postMessage(job, [])
      } catch (error) {
        close()
        reject(error)
      }
    })
  return launch(true)
}

export async function releaseExport(file: File) {
  const root = await navigator.storage.getDirectory()
  const exports = await root.getDirectoryHandle('exports')
  await exports.removeEntry(file.name)
}
