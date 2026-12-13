import {
  addMarkers,
  type AudioClip,
  beatTimesOnTimeline,
  type Project,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { makeMutable } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { reportAndReturn } from '@/lib/nexo'

type BeatDetectionState = { status: 'idle' | 'analyzing' | 'failed' }

export const useBeatDetection = create<BeatDetectionState>()(() => ({
  status: 'idle',
}))

export const beatProgress = makeMutable(0)

export const audioClipToAnalyze = (project: Project, timeUs: number) =>
  project.audioClips.findLast(
    (clip) =>
      timeUs >= clip.startUs && timeUs < clip.startUs + clip.outUs - clip.inUs
  ) ?? project.audioClips.at(0)

export const detectBeats = async (
  project: Project,
  clip: AudioClip,
  edit: (change: (project: Project) => Project) => void
) => {
  const asset = project.assets[clip.assetId]
  if (!asset || useBeatDetection.getState().status === 'analyzing') return
  beatProgress.set(0)
  useBeatDetection.setState({ status: 'analyzing' })
  const subscription = TrimoEngine.addListener('onBeatProgress', (event) =>
    beatProgress.set(event.progress)
  )
  const beatsUs = await TrimoEngine.detectBeats(
    asset.uri,
    clip.inUs,
    clip.outUs
  ).catch(reportAndReturn('engine-beats', null))
  subscription.remove()
  useBeatDetection.setState({ status: beatsUs ? 'idle' : 'failed' })
  if (!beatsUs) return
  edit((current) => {
    const latest = current.audioClips.find(
      (candidate) => candidate.id === clip.id
    )
    if (!latest) return current
    return addMarkers(
      current,
      beatTimesOnTimeline(latest, beatsUs).map((timeUs) => ({
        id: randomUUID(),
        timeUs,
      }))
    )
  })
}
