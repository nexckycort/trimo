import { AgentError } from '@trimo/agent'
import { originalFile } from '@/editor/derived-jobs'
import { editorStore } from '@/editor/editor-store'
import { sampleTimesUs } from './contact-sheet-model'
import type {
  ContactSheetRequest,
  ContactSheetResult,
} from './contact-sheet.worker'

let rendering = false

export const sourceContactSheet = async (
  assetId: string,
  options: {
    timeUs?: number
    timesUs?: readonly number[]
    count?: number
    maxSize: number
    format: 'jpeg' | 'png'
  },
  signal: AbortSignal
) => {
  const project = editorStore.state.history.present
  if (!project.id) throw new AgentError('no_project', 'Open a project first')
  const asset = project.assets[assetId]
  if (!asset)
    throw new AgentError('not_found', 'The source asset was not found')
  if (asset.kind === 'audio')
    throw new AgentError('unsupported_media', 'An audio asset has no frames')
  if (asset.width * asset.height > 8_192 * 4_320)
    throw new AgentError(
      'unsupported_media',
      'The source exceeds the contact sheet pixel limit'
    )
  if (rendering)
    throw new AgentError('busy', 'A contact sheet is already rendering')
  const requested =
    options.timesUs ??
    (options.timeUs === undefined ? undefined : [options.timeUs])
  if (
    requested?.some((timeUs) =>
      asset.kind === 'image' ? timeUs !== 0 : timeUs >= asset.durationUs
    )
  )
    throw new AgentError(
      'bad_request',
      'A source timestamp is outside the asset range'
    )
  if (asset.kind === 'image' && requested && requested.length > 1)
    throw new AgentError('bad_request', 'An image has one source frame at 0us')
  const timesUs = requested
    ? requested.slice().sort((a, b) => a - b)
    : sampleTimesUs(asset.durationUs, options.count ?? 8)
  rendering = true
  try {
    const file = await originalFile(asset)
    signal.throwIfAborted()
    if (!file)
      throw new AgentError('file_not_found', 'The source asset file is missing')
    const sheet = await capture(
      {
        file,
        kind: asset.kind,
        width: asset.width,
        height: asset.height,
        timesUs,
        maxSize: options.maxSize,
        mime: options.format === 'png' ? 'image/png' : 'image/jpeg',
      },
      signal
    )
    if (editorStore.state.history.present.id !== project.id)
      throw new AgentError('project_changed', 'The open project changed')
    return sheet
  } finally {
    rendering = false
  }
}

const capture = (request: ContactSheetRequest, signal: AbortSignal) =>
  new Promise<ContactSheetResult>((resolve, reject) => {
    const worker = new Worker(
      new URL('./contact-sheet.worker.ts', import.meta.url),
      { type: 'module' }
    )
    const close = () => {
      worker.terminate()
      signal.removeEventListener('abort', abort)
    }
    const abort = () => {
      close()
      reject(new AgentError('cancelled', 'The contact sheet was cancelled'))
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.addEventListener(
      'message',
      ({
        data,
      }: MessageEvent<{ result: ContactSheetResult } | { error: string }>) => {
        close()
        if ('result' in data) resolve(data.result)
        else reject(new AgentError('preview_unavailable', data.error))
      },
      { once: true }
    )
    worker.addEventListener(
      'error',
      () => {
        close()
        reject(
          new AgentError(
            'preview_unavailable',
            'The contact sheet worker failed'
          )
        )
      },
      { once: true }
    )
    worker.postMessage(request, [])
  })
