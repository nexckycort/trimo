import { type Canvas, toEngineTimeline, type Project } from '@trimo/core'
import { type ReactNode, type RefObject, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { PreviewView, type PreviewViewRef } from 'trimo-engine'
import { Colors } from '@/constants/theme'
import { useProxies } from './proxy-store'
import type { Playback } from './use-playback'

export function Preview({
  project,
  previewRef,
  playback,
  isPlaying,
  children,
}: {
  project: Project
  previewRef: RefObject<PreviewViewRef | null>
  playback: Playback
  isPlaying: boolean
  children?: ReactNode
}) {
  const { onTimeUpdate, onEnded } = playback
  const proxyUris = useProxies((state) => state.uris)
  const [adoptedUris, setAdoptedUris] = useState(proxyUris)
  if (!isPlaying && adoptedUris !== proxyUris) setAdoptedUris(proxyUris)
  return (
    <View style={styles.stage}>
      <View style={[styles.frame, { aspectRatio: aspect(project.canvas) }]}>
        <PreviewView
          ref={previewRef}
          style={StyleSheet.absoluteFill}
          timeline={JSON.stringify(toEngineTimeline(project, adoptedUris))}
          onTimeUpdate={(event) => onTimeUpdate(event.nativeEvent.timeUs)}
          onPlaybackEnded={onEnded}
        />
        {children}
      </View>
    </View>
  )
}

const aspect = (canvas: Canvas) => canvas.width / canvas.height

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  frame: {
    maxWidth: '100%',
    maxHeight: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
})
