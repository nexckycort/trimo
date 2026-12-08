import { projectDurationUs } from '@trimo/core'
import { type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type PreviewViewRef, TrimoEngine } from 'trimo-engine'
import { Toaster } from '@/components/ui/toast'
import { ExportSettingsProvider } from '@/export/export-settings'
import { ExportSettingsPanel } from '@/export/export-settings-panel'
import { editorOpened } from '@/lib/busy'
import { createStyles } from '@/theme/use-theme'
import { EditorHeader } from './editor-header'
import { useEditor, useShownProject } from './editor-store'
import { EditorTimeline } from './editor-timeline'
import { ClipHandle } from './framing/clip-handle'
import { CropHandle } from './framing/crop-handle'
import { showUncropped, useCroppingClipId } from './framing/crop-store'
import { withoutOverlay } from './overlay/lift'
import { useLiftedOverlayId } from './overlay/lift-store'
import { OverlayHandle } from './overlay/overlay-handle'
import { Preview } from './preview'
import { PreviewSelection } from './preview-selection'
import type { EditorView } from './session/session'
import { useSession } from './session/use-session'
import { SocialPreviewOverlay } from './social/social-preview-overlay'
import { cancelMotionAnalyses } from './stabilize/stabilize-store'
import { TextHandle } from './text/text-handle'
import { withoutText } from './text/use-text-image'
import { ToolBar } from './tools/tool-bar'
import { ToolProvider } from './tools/tool-context'
import { ToolHosts } from './tools/tool-hosts'
import { ToolSheet } from './tools/tool-sheet'
import { useToolStore } from './tools/tool-store'
import { useToolBackHandler } from './tools/use-tool-back-handler'
import { Transport } from './transport'
import { type Playback, usePlayback } from './use-playback'

export function EditorScreen({ view }: { view: EditorView }) {
  const styles = useStyles()
  const durationUs = useEditor((state) =>
    projectDurationUs(state.history.present)
  )
  const previewRef = useRef<PreviewViewRef>(null)
  const { playheadUs, playing, pxPerSecond, saveSoon } = useSession(view)
  const { playback, isPlaying } = usePlayback(previewRef, durationUs, {
    playheadUs,
    playing,
    onRest: saveSoon,
  })
  const { play, pause, seek } = playback
  const edit = useEditor((state) => state.edit)
  const select = useEditor((state) => state.setSelection)
  const openPanel = useToolStore((state) => state.openPanel)
  const closePanel = useToolStore((state) => state.closePanel)
  useToolBackHandler()
  useEffect(() => {
    TrimoEngine.traceEnd('open-project')
    editorOpened()
  }, [])
  useEffect(() => cancelMotionAnalyses, [])

  return (
    <ToolProvider
      value={{
        playheadUs,
        playing,
        previewRef,
        play,
        pause,
        seek,
        edit,
        select,
        openPanel,
        closePanel,
      }}
    >
      <SafeAreaView style={styles.screen} edges={EDGES}>
        <ExportSettingsProvider>
          <EditorHeader />
          <View style={styles.body}>
            <EditorStage
              previewRef={previewRef}
              playback={playback}
              isPlaying={isPlaying}
            >
              <SocialPreviewOverlay />
              <PreviewSelection playheadUs={playheadUs}>
                <ClipHandle playheadUs={playheadUs} />
                <CropHandle />
                <TextHandle playheadUs={playheadUs} />
                <OverlayHandle playheadUs={playheadUs} />
              </PreviewSelection>
            </EditorStage>
            <Transport
              playback={playback}
              isPlaying={isPlaying}
              durationUs={durationUs}
            />
            <View>
              <EditorTimeline playback={playback} pxPerSecond={pxPerSecond} />
              <ToolBar />
              <ToolSheet />
            </View>
            <ExportSettingsPanel />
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
  children,
}: {
  previewRef: RefObject<PreviewViewRef | null>
  playback: Playback
  isPlaying: boolean
  children: ReactNode
}) {
  const project = useShownProject()
  const croppingClipId = useCroppingClipId()
  const liftedTextId = useEditor((state) => state.selectedTextId)
  const selectedOverlayId = useEditor((state) => state.selectedOverlayId)
  const liftedOverlayId = useLiftedOverlayId()
  return (
    <Preview
      project={withoutOverlay(
        withoutText(showUncropped(project, croppingClipId), liftedTextId),
        liftedOverlayId === selectedOverlayId ? liftedOverlayId : null
      )}
      previewRef={previewRef}
      playback={playback}
      isPlaying={isPlaying}
      onSelectMissing={(missing) =>
        useEditor
          .getState()
          .setSelection({ scope: missing.scope, id: missing.id })
      }
    >
      {children}
    </Preview>
  )
}

const EDGES = ['top', 'left', 'right'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1 },
}))
