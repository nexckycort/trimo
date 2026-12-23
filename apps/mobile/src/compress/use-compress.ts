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
  | { tag: 'Failed'; message: string }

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
    const compressFrom = async (
      index: number,
      done: CompressResult[]
    ): Promise<CompressResult[]> => {
      const video = videos[index]
      if (!video) return done
      return compressFrom(index + 1, [...done, await compressOne(video, index)])
    }
    holdBackgroundWork(true)
    setPhase(
      await compressFrom(0, []).then(
        (results): CompressPhase => ({ tag: 'Done', results }),
        failure
      )
    )
    holdBackgroundWork(false)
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

const failure = (error: unknown): CompressPhase => {
  if (error instanceof CodedError && error.code === EXPORT_CANCELLED)
    return { tag: 'Idle' }
  return {
    tag: 'Failed',
    message: errorSummary(error),
  }
}
