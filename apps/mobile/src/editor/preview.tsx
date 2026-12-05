import { type Canvas, toEngineTimeline, type Project } from '@trimo/core'
import { type ReactNode, type RefObject, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { PreviewView, type PreviewViewRef } from 'trimo-engine'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useTimelineRevision } from './preview-sync'
import { markTimelineApplied } from './preview-sync-store'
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
  const [failedTimeline, setFailedTimeline] = useState<string | null>(null)
  const [problemTimeline, setProblemTimeline] = useState<string | null>(null)
  const [stage, setStage] = useState({ width: 0, height: 0 })
  if (!isPlaying && adoptedUris !== proxyUris) setAdoptedUris(proxyUris)
  const timeline = JSON.stringify(toEngineTimeline(project, adoptedUris))
  const revision = useTimelineRevision(timeline)
  return (
    <View
      style={styles.stage}
      onLayout={(event) =>
        setStage({
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        })
      }
    >
      <View style={[styles.frame, fit(stage, aspect(project.canvas))]}>
        <PreviewView
          ref={previewRef}
          style={StyleSheet.absoluteFill}
          timeline={timeline}
          timelineRevision={revision}
          onTimeUpdate={(event) => onTimeUpdate(event.nativeEvent.timeUs)}
          onPlaybackEnded={onEnded}
          onTimelineError={() => setFailedTimeline(timeline)}
          onError={() => setProblemTimeline(timeline)}
          onTimelineApplied={(event) =>
            markTimelineApplied(event.nativeEvent.revision)
          }
        />
        {failedTimeline === timeline ? (
          <View style={[StyleSheet.absoluteFill, styles.error]}>
            <Text style={styles.errorText}>{strings.editor.previewFailed}</Text>
          </View>
        ) : null}
        {children}
        {problemTimeline === timeline ? (
          <Text style={styles.problem}>{strings.editor.previewProblem}</Text>
        ) : null}
      </View>
    </View>
  )
}

const aspect = (canvas: Canvas) => canvas.width / canvas.height

const fit = (stage: { width: number; height: number }, ratio: number) => {
  const width = Math.min(stage.width, stage.height * ratio)
  return { width, height: width / ratio }
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  frame: { backgroundColor: '#000' },
  error: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  errorText: { color: Colors.textSecondary, textAlign: 'center' },
  problem: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: 8,
    overflow: 'hidden',
    color: Colors.text,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    fontSize: 13,
    textAlign: 'center',
    pointerEvents: 'none',
  },
})
