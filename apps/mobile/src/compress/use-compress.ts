import {
  type CompressTarget,
  compressPlan,
  createProject,
  insertClips,
  toEngineTimeline,
} from '@trimo/core'
import { CodedError } from 'expo'
import { randomUUID } from 'expo-crypto'
import { File } from 'expo-file-system'
import { useEffect, useState } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { EXPORT_CANCELLED, TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { errorSummary } from '@/lib/error-causes'
import { holdBackgroundWork } from '@/lib/job-queue'
import { discardPicked, type PickedVideo } from '@/lib/media-import'
import { reportError } from '@/lib/nexo'
import { compressBatch } from './compress-batch'

export const useCompressQueue = create<{ videos: PickedVideo[] }>()(() => ({
  videos: [],
}))

export type CompressResult = {
  beforeBytes: number
  afterBytes: number
  fileUri: string
}

export type CompressPhase =
  | { tag: 'Idle' }
  | { tag: 'Compressing'; index: number }
  | { tag: 'Done'; results: CompressResult[] }
  | {
      tag: 'Interrupted'
      message: string | null
      results: CompressResult[]
      target: CompressTarget
    }

export const useCompress = () => {
  const [phase, setPhase] = useState<CompressPhase>({ tag: 'Idle' })
  const progress = useSharedValue(0)

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
      progress.set(event.progress)
    )
    return () => {
      subscription.remove()
      void TrimoEngine.cancelExport()
      holdBackgroundWork(false)
      discardPicked(useCompressQueue.getState().videos)
      useCompressQueue.setState({ videos: [] })
    }
  }, [progress])

  const start = async (
    videos: readonly PickedVideo[],
    target: CompressTarget
  ) => {
    const compressOne = async (video: PickedVideo, index: number) => {
      progress.set(0)
      setPhase({ tag: 'Compressing', index })
      const timeline = JSON.stringify(
        toEngineTimeline(singleClipProject(video))
      )
      const options = compressPlan(video, target).options
      const result = await TrimoEngine.exportVideo(timeline, options).catch(
        (error: unknown) => {
          if (
            !(error instanceof CodedError && error.code === 'ERR_AAC_DECODER')
          )
            throw error
          progress.set(0)
          return TrimoEngine.exportVideo(timeline, {
            ...options,
            audioBitrate: 0,
          })
        }
      )
      return {
        beforeBytes: video.bytes,
        afterBytes: new File(result.fileUri).size,
        fileUri: result.fileUri,
      }
    }
    holdBackgroundWork(true)
    const completed = phase.tag === 'Interrupted' ? phase.results : []
    const batch = await compressBatch(videos, completed, compressOne)
    holdBackgroundWork(false)
    if (batch.tag === 'Done') return setPhase(batch)
    const error = batch.error
    const cancelled =
      error instanceof CodedError && error.code === EXPORT_CANCELLED
    if (cancelled && batch.results.length === 0)
      return setPhase({ tag: 'Idle' })
    if (!cancelled) reportError(error, { area: 'compress' })
    setPhase({
      tag: 'Interrupted',
      target,
      results: batch.results,
      message: cancelled ? null : errorSummary(error),
    })
  }

  return {
    phase,
    progress,
    start,
    cancel: () => void TrimoEngine.cancelExport(),
    reset: () => setPhase({ tag: 'Idle' }),
  }
}

const singleClipProject = (video: PickedVideo) => {
  const now = Date.now()
  return insertClips(
    createProject({ id: randomUUID(), name: '', now }),
    [
      {
        clipId: randomUUID(),
        asset: {
          id: randomUUID(),
          uri: video.uri,
          kind: 'video',
          durationUs: video.durationUs,
          width: video.width,
          height: video.height,
        },
      },
    ],
    0
  )
}
