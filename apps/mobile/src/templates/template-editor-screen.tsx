import {
  isTunnel,
  type Project,
  projectDurationUs,
  syncNestedLayers,
  type Template,
} from '@trimo/core'
import { type RefObject, useEffect, useRef } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type PreviewViewRef, TrimoEngine } from 'trimo-engine'
import { Toaster } from '@/components/ui/toast'
import { useEditor, useShownProject } from '@/editor/editor-store'
import { Preview } from '@/editor/preview'
import { FRESH_VIEW } from '@/editor/session/session'
import { useSession } from '@/editor/session/use-session'
import { useScrubSeek } from '@/editor/timeline/use-scrub-seek'
import { ToolProvider } from '@/editor/tools/tool-context'
import { useToolStore } from '@/editor/tools/tool-store'
import { type Playback, usePlayback } from '@/editor/use-playback'
import { ExportSettingsProvider } from '@/export/export-settings'
import { ExportSettingsPanel } from '@/export/export-settings-panel'
import { editorOpened } from '@/lib/busy'
import { createStyles } from '@/theme/use-theme'
import { SlotReframe } from './slot-reframe'
import { TemplateEditorHeader } from './template-editor-header'
import { TemplateTabs } from './template-tabs'
import { TemplateTransport } from './template-transport'

export function TemplateEditorScreen({
  template,
}: {
  template: Template | null
}) {
  const styles = useStyles()
  const durationUs = useEditor((state) =>
    projectDurationUs(state.history.present)
  )
  const previewRef = useRef<PreviewViewRef>(null)
  const { playheadUs, playing, saveSoon } = useSession(FRESH_VIEW)
  const { playback, isPlaying } = usePlayback(previewRef, durationUs, {
    playheadUs,
    playing,
    onRest: saveSoon,
  })
  useScrubSeek(playback)
  const show = async (timeUs: number) => {
    if (playing.get()) await playback.pause()
    playback.jump(timeUs)
  }
  const commit = useEditor((state) => state.edit)
  const edit = (change: (project: Project) => Project) =>
    commit((project) => {
      const next = change(project)
      return next === project ? project : syncNestedLayers(next)
    })
  const select = useEditor((state) => state.setSelection)
  const openPanel = useToolStore((state) => state.openPanel)
  const closePanel = useToolStore((state) => state.closePanel)
  useEffect(() => {
    TrimoEngine.traceEnd('open-project')
    editorOpened()
  }, [])

  return (
    <ToolProvider
      value={{
        playheadUs,
        playing,
        previewRef,
        play: playback.play,
        playRange: playback.playRange,
        pause: playback.pause,
        seek: show,
        edit,
        select,
        openPanel,
        closePanel,
      }}
    >
      <SafeAreaView style={styles.screen} edges={EDGES}>
        <ExportSettingsProvider>
          <TemplateEditorHeader />
          <View style={styles.body}>
            <TemplateStage
              previewRef={previewRef}
              playback={playback}
              isPlaying={isPlaying}
            />
            <TemplateTransport
              playback={playback}
              isPlaying={isPlaying}
              durationUs={durationUs}
            />
            <TemplateTabs template={template} />
            <ExportSettingsPanel />
          </View>
        </ExportSettingsProvider>
        <Toaster />
      </SafeAreaView>
    </ToolProvider>
  )
}

function TemplateStage({
  previewRef,
  playback,
  isPlaying,
}: {
  previewRef: RefObject<PreviewViewRef | null>
  playback: Playback
  isPlaying: boolean
}) {
  const project = useShownProject()
  return (
    <Preview
      project={project}
      previewRef={previewRef}
      playback={playback}
      isPlaying={isPlaying}
    >
      {isTunnel(project) ? null : <SlotReframe />}
    </Preview>
  )
}

const EDGES = ['top', 'left', 'right', 'bottom'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1 },
}))
