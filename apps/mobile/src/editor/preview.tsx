import { type Canvas, toEngineTimeline, type Project } from '@trimo/core'
import { StyleSheet, View } from 'react-native'
import { PreviewView } from 'trimo-engine'
import { Colors } from '@/constants/theme'
import { useProxies } from './proxy-store'
import type { Playback } from './use-playback'

export function Preview({
  project,
  playback,
}: {
  project: Project
  playback: Playback
}) {
  const proxyUris = useProxies((state) => state.uris)
  return (
    <View style={styles.stage}>
      <View style={[styles.frame, { aspectRatio: aspect(project.canvas) }]}>
        <PreviewView
          ref={playback.previewRef}
          style={StyleSheet.absoluteFill}
          timeline={JSON.stringify(toEngineTimeline(project, proxyUris))}
          onTimeUpdate={(event) =>
            playback.onTimeUpdate(event.nativeEvent.timeUs)
          }
          onPlaybackEnded={playback.onEnded}
        />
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
