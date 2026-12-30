import { addBeatMarkers, type AudioClip, type Project } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { makeMutable } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { reportAndReturn } from '@/lib/nexo'
import type { BeatDetectionState } from './beat-status'

export const useBeatDetection = create<BeatDetectionState>()(() => ({
  analyzing: false,
  failed: null,
}))

export const beatProgress = makeMutable(0)

export const detectBeats = async (
  project: Project,
  clip: AudioClip,
  edit: (change: (project: Project) => Project) => void
) => {
  const asset = project.assets[clip.assetId]
  if (!asset || useBeatDetection.getState().analyzing) return
  beatProgress.set(0)
  useBeatDetection.setState({ analyzing: true, failed: null })
  const subscription = TrimoEngine.addListener('onBeatProgress', (event) =>
    beatProgress.set(event.progress)
  )
  const beatsUs = await TrimoEngine.detectBeats(
    asset.uri,
    clip.inUs,
    clip.outUs
  ).catch(reportAndReturn('engine-beats', null))
  subscription.remove()
  useBeatDetection.setState({
    analyzing: false,
    failed: beatsUs ? null : { projectId: project.id, clipId: clip.id },
  })
  if (!beatsUs) return
  edit((current) =>
    current.id === project.id
      ? addBeatMarkers(current, clip.id, beatsUs, randomUUID)
      : current
  )
}
