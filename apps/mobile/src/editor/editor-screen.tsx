import { projectEndUs, showUncropped } from '@trimo/core'
import { media } from '@trimo/theme'
import { type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type PreviewViewRef, TrimoEngine } from 'trimo-engine'
import { Toaster } from '@/components/ui/toast'
import { ExportSettingsProvider } from '@/export/export-settings'
import { ExportSettingsPanel } from '@/export/export-settings-panel'
import { editorOpened } from '@/lib/busy'
import { SaveTemplateButton } from '@/templates/save-template-button'
import { createStyles } from '@/theme/use-theme'
import { clearMix } from './audio/mix-store'
import { useVoiceActivitySync } from './audio/use-voice-activity'
import { EditorHeader } from './editor-header'
import { useEditor, useShownProject } from './editor-store'
import { EditorTimeline } from './editor-timeline'
import { ClipHandle } from './framing/clip-handle'
import { CropHandle } from './framing/crop-handle'
import { useCroppingClipId } from './framing/crop-store'
import { FullscreenControls } from './fullscreen/fullscreen-controls'
import {
  setPreviewFullscreen,
  usePreviewFullscreen,
} from './fullscreen/fullscreen-store'
import { MaskHandle } from './look/mask-handle'
import { replaceMissing, showMissing } from './missing-media-actions'
import { OptimizingDialog, OptimizingIndicator } from './optimizing-dialog'
import { withoutOverlay } from './overlay/lift'
import { LiftProvider, useLiftedOverlayId } from './overlay/lift-context'
import { OverlayHandle } from './overlay/overlay-handle'
import { Preview } from './preview'
import { PreviewSelection } from './preview-selection'
import type { EditorView } from './session/session'
import { useSession } from './session/use-session'
import { SocialPreviewOverlay } from './social/social-preview-overlay'
import { cancelMotionAnalyses } from './stabilize/stabilize-store'
import { useHiddenTextIds } from './text/engine-text-store'
import { TextHandle } from './text/text-handle'
import { ToolBar } from './tools/tool-bar'
import { ToolProvider, useTool } from './tools/tool-context'
import { ToolHosts } from './tools/tool-hosts'
import { ToolSheet } from './tools/tool-sheet'
import { useToolStore } from './tools/tool-store'
import { useToolBackHandler } from './tools/use-tool-back-handler'
import { Transport } from './transport'
import { type Playback, usePlayback } from './use-playback'
import { VoiceOverPrompter } from './voice-over/voice-over-prompter'

export function EditorScreen({ view }: { view: EditorView }) {
  const styles = useStyles()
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
  const setControlsHeight = useToolStore((state) => state.setControlsHeight)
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
            <LiftProvider>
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
                  <MaskHandle playheadUs={playheadUs} />
                </PreviewSelection>
                <VoiceOverPrompter />
              </EditorStage>
            </LiftProvider>
            <OptimizingIndicator />
            <View style={fullscreen ? styles.hidden : null}>
              <Transport
                playback={playback}
                isPlaying={isPlaying}
                durationUs={durationUs}
              />
            </View>
            <View
              style={fullscreen ? styles.hidden : null}
              onLayout={(event) => {
                if (!fullscreen)
                  setControlsHeight(event.nativeEvent.layout.height)
              }}
            >
              <EditorTimeline playback={playback} pxPerSecond={pxPerSecond} />
              <ToolBar />
            </View>
            <View style={fullscreen ? styles.hidden : styles.sheet}>
              <ToolSheet />
            </View>
            <ExportSettingsPanel>
              <SaveTemplateButton />
            </ExportSettingsPanel>
          </View>
        </ExportSettingsProvider>
        <ToolHosts />
        <OptimizingDialog />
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
  const tool = useTool()
  const project = useShownProject()
  const croppingClipId = useCroppingClipId()
  const hiddenTextIds = useHiddenTextIds(isPlaying)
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
      hiddenTextIds={hiddenTextIds}
      previewRef={previewRef}
      playback={playback}
      isPlaying={isPlaying}
      onSelectMissing={(missing) => void showMissing(missing, tool)}
      onReplaceMissing={(missing) => void replaceMissing(missing, tool)}
    >
      {children}
    </Preview>
  )
}

const EDGES = ['top', 'left', 'right'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  dark: { backgroundColor: media.frame },
  body: { flex: 1 },
  hidden: { display: 'none' },
  sheet: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  fullscreen: { backgroundColor: media.frame },
}))
