import { type Canvas, toEngineTimeline, type Project } from '@trimo/core'
import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { PreviewView, type PreviewViewRef } from 'trimo-engine'
import { media, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { stageInset } from './preview-stage'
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
  const [problem, setProblem] = useState({ timeline: '', detail: '' })
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const styles = useStyles()
  if (!isPlaying && adoptedUris !== proxyUris) setAdoptedUris(proxyUris)
  const timeline = JSON.stringify(toEngineTimeline(project, adoptedUris))
  const revision = useTimelineRevision(timeline)
  const fitted = fit(stage, aspect(project.canvas))
  useEffect(() => {
    stageInset.set({
      x: Math.max(0, (stage.width - fitted.width) / 2),
      y: Math.max(0, (stage.height - fitted.height) / 2),
    })
  }, [stage.width, stage.height, fitted.width, fitted.height])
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
      <View testID='preview' style={[styles.frame, fitted]}>
        <PreviewView
          ref={previewRef}
          style={StyleSheet.absoluteFill}
          timeline={timeline}
          timelineRevision={revision}
          onTimeUpdate={(event) => onTimeUpdate(event.nativeEvent.timeUs)}
          onPlaybackEnded={onEnded}
          onTimelineError={() => setFailedTimeline(timeline)}
          onError={(event) =>
            setProblem({ timeline, detail: event.nativeEvent.message })
          }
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
        {problem.timeline === timeline ? (
          <Text style={styles.problem}>
            {strings.editor.previewProblem}
            <Text style={styles.problemDetail}>{`\n${problem.detail}`}</Text>
          </Text>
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

const useStyles = createStyles((colors) => ({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  frame: { backgroundColor: media.frame },
  error: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  errorText: { color: media.mutedForeground, textAlign: 'center' },
  problem: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: 8,
    overflow: 'hidden',
    color: media.foreground,
    backgroundColor: media.scrim,
    fontSize: 13,
    textAlign: 'center',
    pointerEvents: 'none',
  },
  problemDetail: { color: media.mutedForeground, fontSize: 11 },
}))
