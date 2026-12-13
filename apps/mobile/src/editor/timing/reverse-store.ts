import type { Asset, Clip } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { useEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { createStore } from 'zustand/vanilla'
import { backgroundJobs } from '@/lib/job-queue'
import { reportAndReturn } from '@/lib/nexo'

type ReverseState = { progress: Record<string, number> }

export const reverseJobs = createStore<ReverseState>()(() => ({ progress: {} }))

type Job = {
  clipId: string
  key: string
  source: Asset
  inUs: number
  outUs: number
}

let running: Job | null = null

export const reverseMedia = (clip: Clip, source: Asset) => {
  setProgress(clip.id, 0)
  return backgroundJobs.run('user', () =>
    reverse({
      clipId: clip.id,
      key: `${source.id}-${clip.inUs}-${clip.outUs}`,
      source,
      inUs: clip.inUs,
      outUs: clip.outUs,
    })
  )
}

export const useReverseProgress = () => {
  const progress = useSharedValue(reverseJobs.getState().progress)
  useEffect(
    () =>
      reverseJobs.subscribe((state) => {
        progress.set(state.progress)
      }),
    [progress]
  )
  return progress
}

const reverse = async (job: Job) => {
  running = job
  const dir = new Directory(Paths.document, 'media')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const uri = await TrimoEngine.reverseVideo(
    job.source.uri,
    job.inUs,
    job.outUs,
    job.key,
    new File(dir, `${job.key}.mp4`).uri
  ).catch(reportAndReturn('engine-reverse', null))
  running = null
  reverseJobs.setState((state) => ({
    progress: Object.fromEntries(
      Object.entries(state.progress).filter(([clipId]) => clipId !== job.clipId)
    ),
  }))
  return uri
    ? { ...job.source, id: job.key, uri, durationUs: job.outUs - job.inUs }
    : null
}

const setProgress = (clipId: string, progress: number) =>
  reverseJobs.setState((state) => ({
    progress: { ...state.progress, [clipId]: progress },
  }))

TrimoEngine.addListener('onReverseProgress', (event) => {
  if (running?.key === event.key) setProgress(running.clipId, event.progress)
})
