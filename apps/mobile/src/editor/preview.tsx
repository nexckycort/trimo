import {
  type Canvas,
  isGalleryUri,
  type MediaUser,
  type Project,
  toEngineTimeline,
  usersOfMedia,
} from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import { File } from 'expo-file-system'
import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import {
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native'
import { PreviewView, type PreviewViewRef } from 'trimo-engine'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { createStyles } from '@/theme/use-theme'
import { missingPreviewProxies, needsMediaRefresh } from './media-refresh'
import { refreshMissingMedia, useMissingMedia } from './missing-media-store'
import { failedPickerUri } from './picker-access'
import { StageInsetContext, stageInset } from './preview-stage'
import { useTimelineRevision } from './preview-sync'
import { markTimelineApplied } from './preview-sync-store'
import { previewTimeline } from './preview-timeline'
import { forgetProxies, useProxies } from './proxy-store'
import { useStabilization } from './stabilize/stabilize-store'
import type { Playback } from './use-playback'
import { withoutMissing } from './without-missing'

export function Preview({
  project,
  hiddenTextIds = NONE,
  previewRef,
  playback,
  isPlaying,
  onSelectMissing,
  onReplaceMissing,
  style,
  chrome,
  children,
}: {
  project: Project
  hiddenTextIds?: readonly string[]
  previewRef: RefObject<PreviewViewRef | null>
  playback: Playback
  isPlaying: boolean
  onSelectMissing?: (user: MediaUser) => void
  onReplaceMissing?: (user: MediaUser) => void
  style?: StyleProp<ViewStyle>
  chrome?: ReactNode
  children?: ReactNode
}) {
  const { onTimeUpdate, onEnded, onInterrupted } = playback
  const proxyUris = useProxies((state) => state.uris)
  const stabilizationUris = useStabilization((state) => state.uris)
  const [adoptedUris, setAdoptedUris] = useState(proxyUris)
  const [adoptedStabilization, setAdoptedStabilization] =
    useState(stabilizationUris)
  const [failedTimeline, setFailedTimeline] = useState<string | null>(null)
  const [problem, setProblem] = useState<{
    timeline: string
    detail: string
    uris: readonly string[]
  }>({ timeline: '', detail: '', uris: [] })
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const missing = useMissingMedia(project)
  const lost = usersOfMedia(project, missing.uris).at(0)
  const unloaded = usersOfMedia(project, problem.uris, adoptedUris).at(0)
  const styles = useStyles()
  if (!isPlaying && adoptedUris !== proxyUris) setAdoptedUris(proxyUris)
  if (!isPlaying && adoptedStabilization !== stabilizationUris)
    setAdoptedStabilization(stabilizationUris)
  const timeline = JSON.stringify({
    ...previewTimeline(
      withoutMissing(
        toEngineTimeline(project, adoptedUris, adoptedStabilization),
        missing
      )
    ),
    ...(hiddenTextIds.length > 0 && { hiddenTextIds }),
  })
  const revision = useTimelineRevision(timeline)
  const fitted = fit(stage, aspect(project.canvas))
  const inset = {
    x: Math.max(0, (stage.width - fitted.width) / 2),
    y: Math.max(0, (stage.height - fitted.height) / 2),
  }
  useEffect(() => {
    stageInset.set({ x: inset.x, y: inset.y })
  }, [inset.x, inset.y])
  return (
    <View
      style={[styles.stage, style]}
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
          onTimeUpdate={(event) => onTimeUpdate(event.nativeEvent)}
          onPlaybackEnded={onEnded}
          onPlaybackInterrupted={onInterrupted}
          onTimelineError={(event) => {
            reportError(new Error(event.nativeEvent.message), {
              area: 'engine-timeline',
            })
            setFailedTimeline(timeline)
          }}
          onError={(event) => {
            const { message, uris } = event.nativeEvent
            const error = new Error(message)
            const tags = { area: 'engine-preview' }
            if (needsMediaRefresh(message)) {
              const assets = Object.values(project.assets)
              const gone = missingPreviewProxies(
                Object.keys(project.assets),
                adoptedUris,
                useProxies.getState().uris,
                (uri) => new File(uri).exists
              )
              if (gone.size) forgetProxies(gone)
              const failed = failedPickerUri(
                message,
                assets.map((asset) => asset.uri)
              )
              void refreshMissingMedia(project.assets, true, failed).then(
                (unreadable) => {
                  if (failed && unreadable.includes(failed)) return
                  reportError(error, tags, {
                    reportedSources: uris.length,
                    gallerySources: assets.filter((asset) =>
                      isGalleryUri(asset.uri)
                    ).length,
                    unreadableGallerySources:
                      unreadable.filter(isGalleryUri).length,
                    missingLocalSources: unreadable.filter((uri) =>
                      uri.startsWith('file://')
                    ).length,
                    missingProxies: gone.size,
                  })
                }
              )
            } else reportError(error, tags)
            setProblem({
              timeline,
              detail: event.nativeEvent.message,
              uris: event.nativeEvent.uris,
            })
          }}
          onTimelineApplied={(event) =>
            markTimelineApplied(event.nativeEvent.revision)
          }
        />
        {failedTimeline === timeline ? (
          <View style={[StyleSheet.absoluteFill, styles.error]}>
            <Text style={styles.errorText}>{strings.editor.previewFailed}</Text>
          </View>
        ) : null}
        <StageInsetContext value={inset}>{children}</StageInsetContext>
        {lost ? (
          <MissingMediaProblem
            local={missing.uris.some((uri) => uri.startsWith('file://'))}
            missing={lost}
            onReplace={onReplaceMissing}
          />
        ) : null}
        {!lost && problem.timeline === timeline ? (
          <PreviewProblem
            title={strings.editor.previewProblem}
            detail={
              unloaded
                ? strings.editor.missingMedia(missingLabel(unloaded))
                : problem.detail
            }
            onPress={
              unloaded && onSelectMissing && (() => onSelectMissing(unloaded))
            }
          />
        ) : null}
      </View>
      {chrome}
    </View>
  )
}

function MissingMediaProblem({
  local,
  missing,
  onReplace,
}: {
  local: boolean
  missing: MediaUser
  onReplace: ((user: MediaUser) => void) | undefined
}) {
  const label = missingLabel(missing)
  return (
    <PreviewProblem
      title={
        local
          ? strings.export.localMissingTitle
          : Platform.OS === 'ios'
            ? strings.editor.missingFromPhotos
            : strings.editor.missingFromGallery
      }
      detail={
        missing.scope === 'audio'
          ? strings.editor.missingMedia(label)
          : strings.editor.replaceMissing(label)
      }
      onPress={onReplace && (() => onReplace(missing))}
    />
  )
}

function PreviewProblem({
  title,
  detail,
  onPress,
}: {
  title: string
  detail: string
  onPress: (() => void) | undefined
}) {
  const styles = useStyles()
  const message = (
    <Text style={styles.problemText}>
      {title}
      <Text style={styles.problemDetail}>{`\n${detail}`}</Text>
    </Text>
  )
  if (!onPress)
    return <View style={[styles.problem, styles.passThrough]}>{message}</View>
  return (
    <Pressable
      style={styles.problem}
      accessibilityRole='button'
      onPress={onPress}
    >
      {message}
    </Pressable>
  )
}

const missingLabel = (user: MediaUser) => {
  const number = user.index + 1
  if (user.scope === 'clip') return strings.editor.missingClip(number)
  if (user.scope === 'overlay') return strings.editor.missingOverlay(number)
  return strings.editor.missingAudio(number)
}

const NONE: readonly string[] = []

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
    backgroundColor: media.scrim,
  },
  passThrough: { pointerEvents: 'none' },
  problemText: {
    color: media.foreground,
    fontSize: 13,
    textAlign: 'center',
  },
  problemDetail: { color: media.mutedForeground, fontSize: 11 },
}))
