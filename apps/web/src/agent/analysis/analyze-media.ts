import {
  ANALYSIS_KINDS,
  AnalyzeMedia,
  AgentError,
  DEFAULT_ANALYSIS_US,
  MAX_ANALYSIS_US,
  MAX_AUDIO_ANALYSIS_US,
} from '@trimo/agent'
import { Schema } from 'effect'
import { originalFile } from '@/editor/derived-jobs'
import { editorStore } from '@/editor/editor-store'
import { withHeartbeat } from '../commands/heartbeat'
import type { AgentCommandHandler } from '../dispatch'
import { analyzeTranscript } from './asset-transcript'
import type {
  MediaAnalysisRequest,
  MediaAnalysisResult,
} from './media-analysis.worker'
import { transcriptClips } from './placements'

const cache = new Map<string, MediaAnalysisResult>()
const transcripts = new Map<
  string,
  Awaited<ReturnType<typeof analyzeTranscript>>
>()
let analyzing = false

export const analyzeMedia: AgentCommandHandler = async (params, context) => {
  const decoded = Schema.decodeUnknownResult(AnalyzeMedia)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid media analysis request',
      String(decoded.failure)
    )
  const options = decoded.success
  const project = editorStore.state.history.present
  if (!project.id) throw new AgentError('no_project', 'Open a project first')
  const asset = project.assets[options.assetId]
  if (!asset)
    throw new AgentError('not_found', 'The source asset was not found')
  if (asset.kind === 'image')
    throw new AgentError(
      'unsupported_media',
      'Media analysis requires audio or video'
    )
  const kinds = options.kinds ?? ANALYSIS_KINDS
  const startUs = options.wholeAsset ? 0 : (options.startUs ?? 0)
  const endUs = options.wholeAsset
    ? asset.durationUs
    : (options.endUs ??
      Math.min(asset.durationUs, startUs + DEFAULT_ANALYSIS_US))
  const framesOrSpeech =
    options.transcribe === true ||
    (asset.kind === 'video' && kinds.includes('shots'))
  const limitUs = framesOrSpeech ? MAX_ANALYSIS_US : MAX_AUDIO_ANALYSIS_US
  if (endUs > asset.durationUs || endUs <= startUs || endUs - startUs > limitUs)
    throw new AgentError(
      'bad_request',
      framesOrSpeech
        ? 'Choose a range within the asset of at most five minutes, or leave out shots and transcribe'
        : 'Choose a range within the asset of at most four hours'
    )
  const file = await originalFile(asset)
  context.signal.throwIfAborted()
  if (!file)
    throw new AgentError('file_not_found', 'The source asset file is missing')
  if (editorStore.state.history.present.id !== project.id)
    throw new AgentError('project_changed', 'The open project changed')
  const key = JSON.stringify([
    project.id,
    asset.id,
    asset.uri,
    file.lastModified,
    file.size,
    startUs,
    endUs,
    kinds,
    options.silenceThresholdDbfs,
    options.minSilenceUs,
  ])
  const scope = {
    assetId: asset.id,
    startUs,
    endUs,
    durationUs: asset.durationUs,
  }
  const stored = cache.get(key)
  const language = options.language ?? 'auto'
  const speechKey = JSON.stringify([key, language])
  const savedTranscript = options.transcribe
    ? transcripts.get(speechKey)
    : undefined
  if (stored && (!options.transcribe || savedTranscript))
    return {
      ...scope,
      ...stored,
      cached: true,
      ...(savedTranscript && {
        transcript: placed(savedTranscript, asset.id),
      }),
    }
  if (analyzing)
    throw new AgentError('busy', 'A media analysis is already running')
  analyzing = true
  try {
    const result =
      stored ??
      (await withHeartbeat(
        runAnalysis(
          {
            file,
            startUs,
            endUs,
            video: asset.kind === 'video',
            kinds,
            ...(options.silenceThresholdDbfs !== undefined && {
              silenceThresholdDbfs: options.silenceThresholdDbfs,
            }),
            ...(options.minSilenceUs !== undefined && {
              minSilenceUs: options.minSilenceUs,
            }),
          },
          context.signal
        ),
        () => context.progress(0, 'Analyzing source media')
      ))
    if (!stored) storeResult(cache, key, result, 24)
    const transcript = options.transcribe
      ? result.audio?.samples
        ? (savedTranscript ??
          (await withHeartbeat(
            analyzeTranscript(
              { file, inUs: startUs, outUs: endUs, offsetUs: startUs },
              language,
              context.signal,
              context.progress
            ),
            () => context.progress(0, 'Analyzing local speech')
          )))
        : { status: 'no_audio' as const }
      : undefined
    if (editorStore.state.history.present.id !== project.id)
      throw new AgentError('project_changed', 'The open project changed')
    if (transcript?.status === 'complete')
      storeResult(transcripts, speechKey, transcript, 8)
    return {
      ...scope,
      ...result,
      cached: false,
      ...(transcript && { transcript: placed(transcript, asset.id) }),
    }
  } finally {
    analyzing = false
  }
}

const placed = (
  transcript:
    | Awaited<ReturnType<typeof analyzeTranscript>>
    | { status: 'no_audio' },
  assetId: string
) =>
  transcript.status === 'complete'
    ? {
        ...transcript,
        clips: transcriptClips(
          editorStore.state.history.present,
          assetId,
          transcript.segments.flatMap((segment) => segment.words)
        ),
      }
    : transcript

const storeResult = <T>(
  entries: Map<string, T>,
  key: string,
  value: T,
  limit: number
) => {
  entries.set(key, value)
  if (entries.size <= limit) return
  const first = entries.keys().next().value
  if (first !== undefined) entries.delete(first)
}

export const runAnalysis = (
  request: MediaAnalysisRequest,
  signal: AbortSignal
) =>
  new Promise<MediaAnalysisResult>((resolve, reject) => {
    const worker = new Worker(
      new URL('./media-analysis.worker.ts', import.meta.url),
      { type: 'module' }
    )
    const finish = () => {
      worker.terminate()
      signal.removeEventListener('abort', abort)
    }
    const abort = () => {
      finish()
      reject(new AgentError('cancelled', 'The media analysis was cancelled'))
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.addEventListener(
      'message',
      ({
        data,
      }: MessageEvent<{ result: MediaAnalysisResult } | { error: string }>) => {
        finish()
        if ('result' in data) resolve(data.result)
        else reject(new AgentError('unsupported_media', data.error))
      },
      { once: true }
    )
    worker.addEventListener(
      'error',
      () => {
        finish()
        reject(new AgentError('job_failed', 'The media analysis worker failed'))
      },
      { once: true }
    )
    worker.postMessage(request, [])
  })
