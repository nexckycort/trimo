import { layoutClips, type MediaUser, projectEndUs } from '@trimo/core'
import { media } from '@trimo/theme'
import { type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { type PreviewViewRef, TrimoEngine } from 'trimo-engine'
import { Toaster } from '@/components/ui/toast'
import { ExportSettingsProvider } from '@/export/export-settings'
import { ExportSettingsPanel } from '@/export/export-settings-panel'
import { editorOpened } from '@/lib/busy'
import { createStyles } from '@/theme/use-theme'
import { clearMix } from './audio/mix-store'
import { useVoiceActivitySync } from './audio/use-voice-activity'
import { EditorHeader } from './editor-header'
import { useEditor, useShownProject } from './editor-store'
import { EditorTimeline } from './editor-timeline'
import { ClipHandle } from './framing/clip-handle'
import { CropHandle } from './framing/crop-handle'
import { showUncropped, useCroppingClipId } from './framing/crop-store'
import { FullscreenControls } from './fullscreen/fullscreen-controls'
import {
  setPreviewFullscreen,
  usePreviewFullscreen,
} from './fullscreen/fullscreen-store'
import { withoutOverlay } from './overlay/lift'
import { useLiftedOverlayId } from './overlay/lift-store'
import { OverlayHandle } from './overlay/overlay-handle'
import { Preview } from './preview'
import { PreviewSelection } from './preview-selection'
import type { EditorView } from './session/session'
import { useSession } from './session/use-session'
import { SocialPreviewOverlay } from './social/social-preview-overlay'
import { cancelMotionAnalyses } from './stabilize/stabilize-store'
import { useHiddenTextId } from './text/engine-text-store'
import { TextHandle } from './text/text-handle'
import { ToolBar } from './tools/tool-bar'
import { ToolProvider } from './tools/tool-context'
import { ToolHosts } from './tools/tool-hosts'
import { ToolSheet } from './tools/tool-sheet'
import { useToolStore } from './tools/tool-store'
import { useToolBackHandler } from './tools/use-tool-back-handler'
import { Transport } from './transport'
import { type Playback, usePlayback } from './use-playback'
import { VoiceOverPrompter } from './voice-over/voice-over-prompter'

export function EditorScreen({ view }: { view: EditorView }) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const durationUs = useEditor((state) => projectEndUs(state.history.present))
  const previewRef = useRef<PreviewViewRef>(null)
  const { playheadUs, playing, pxPerSecond, saveSoon } = useSession(view)
  const { playback, isPlaying } = usePlayback(previewRef, durationUs, {
    playheadUs,
    playing,
    onRest: saveSoon,
  })
  const { play, playRange, pause, jump } = playback
  const edit = useEditor((state) => state.edit)
  const select = useEditor((state) => state.setSelection)
  const openPanel = useToolStore((state) => state.openPanel)
  const closePanel = useToolStore((state) => state.closePanel)
  const fullscreen = usePreviewFullscreen()
  useToolBackHandler()
  useEffect(() => {
    TrimoEngine.traceEnd('open-project')
    editorOpened()
  }, [])
  useVoiceActivitySync()
  useEffect(() => cancelMotionAnalyses, [])
  useEffect(() => clearMix, [])
  useEffect(() => () => setPreviewFullscreen(false), [])

  return (
    <ToolProvider
      value={{
        playheadUs,
        playing,
        previewRef,
        play,
        playRange,
        pause,
        seek: jump,
        edit,
        select,
        openPanel,
        closePanel,
      }}
    >
      <SafeAreaView
        style={[styles.screen, fullscreen ? styles.dark : null]}
        edges={EDGES}
      >
        <ExportSettingsProvider>
          <View style={fullscreen ? styles.hidden : null}>
            <EditorHeader />
          </View>
          <View style={styles.body}>
            <EditorStage
              previewRef={previewRef}
              playback={playback}
              isPlaying={isPlaying}
              chrome={
                <FullscreenControls
                  playback={playback}
                  isPlaying={isPlaying}
                  durationUs={durationUs}
                />
              }
            >
              <SocialPreviewOverlay />
              <PreviewSelection playheadUs={playheadUs}>
                <ClipHandle playheadUs={playheadUs} />
                <CropHandle />
                <TextHandle playheadUs={playheadUs} isPlaying={isPlaying} />
                <OverlayHandle playheadUs={playheadUs} />
              </PreviewSelection>
              <VoiceOverPrompter />
            </EditorStage>
            <View style={fullscreen ? styles.hidden : null}>
              <Transport
                playback={playback}
                isPlaying={isPlaying}
                durationUs={durationUs}
              />
            </View>
            <View style={fullscreen ? styles.hidden : null}>
              <EditorTimeline playback={playback} pxPerSecond={pxPerSecond} />
              <ToolBar />
              <ToolSheet />
            </View>
            <ExportSettingsPanel bottomInset={insets.bottom} />
          </View>
        </ExportSettingsProvider>
        <ToolHosts />
        <Toaster />
      </SafeAreaView>
    </ToolProvider>
  )
}

function EditorStage({
  previewRef,
  playback,
  isPlaying,
  chrome,
  children,
}: {
  previewRef: RefObject<PreviewViewRef | null>
  playback: Playback
  isPlaying: boolean
  chrome: ReactNode
  children: ReactNode
}) {
  const project = useShownProject()
  const croppingClipId = useCroppingClipId()
  const hiddenTextId = useHiddenTextId(isPlaying)
  const selectedOverlayId = useEditor((state) => state.selectedOverlayId)
  const liftedOverlayId = useLiftedOverlayId()
  const fullscreen = usePreviewFullscreen()
  const styles = useStyles()
  if (fullscreen)
    return (
      <Preview
        project={project}
        previewRef={previewRef}
        playback={playback}
        isPlaying={isPlaying}
        style={styles.fullscreen}
        chrome={chrome}
      />
    )
  return (
    <Preview
      project={withoutOverlay(
        showUncropped(project, croppingClipId),
        liftedOverlayId === selectedOverlayId ? liftedOverlayId : null
      )}
      hiddenTextId={hiddenTextId}
      previewRef={previewRef}
      playback={playback}
      isPlaying={isPlaying}
      onSelectMissing={(missing) => void showMissing(missing, playback)}
    >
      {children}
    </Preview>
  )
}

const showMissing = async (missing: MediaUser, playback: Playback) => {
  if (playback.playing.get()) await playback.pause()
  const project = useEditor.getState().history.present
  const items = {
    clip: layoutClips(project.clips),
    overlay: project.overlays,
    audio: project.audioClips,
  }[missing.scope]
  playback.jump(items.find((item) => item.id === missing.id)?.startUs ?? 0)
  useEditor.getState().setSelection({ scope: missing.scope, id: missing.id })
}

const EDGES = ['top', 'left', 'right'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  dark: { backgroundColor: media.frame },
  body: { flex: 1 },
  hidden: { display: 'none' },
  fullscreen: { backgroundColor: media.frame },
}))
