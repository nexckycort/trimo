import {
  addStills,
  type Asset,
  missingShots,
  type Project,
  projectDurationUs,
  setClipCrop,
  syncNestedLayers,
  type Template,
} from '@trimo/core'
import { type RefObject, useEffect, useRef, useState } from 'react'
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
import { busyWhile, editorOpened } from '@/lib/busy'
import { nestedStills } from '@/lib/template-media'
import { createStyles } from '@/theme/use-theme'
import { FrameScreen } from './frame-screen'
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
    commitWithShots(commit, change)
  const [framedId, setFramedId] = useState<string | null>(null)
  const project = useEditor((state) => state.history.present)
  const framed = project.clips.find((clip) => clip.id === framedId)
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
          <View
            style={styles.body}
            accessibilityElementsHidden={framed !== undefined}
            importantForAccessibility={framed ? 'no-hide-descendants' : 'auto'}
          >
            <TemplateEditorHeader />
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
            <TemplateTabs template={template} onFrame={setFramedId} />
            <ExportSettingsPanel />
          </View>
        </ExportSettingsProvider>
        {framed ? (
          <FrameScreen
            key={framed.id}
            project={project}
            clip={framed}
            onCancel={() => setFramedId(null)}
            onDone={(crop) => {
              edit((current) => setClipCrop(current, framed.id, crop))
              setFramedId(null)
            }}
          />
        ) : null}
        <Toaster />
      </SafeAreaView>
    </ToolProvider>
  )
}

const commitWithShots = (
  commit: (change: (project: Project) => Project) => void,
  change: (project: Project) => Project
) => {
  const apply = (stills: readonly Asset[]) =>
    commit((project) => {
      const next = change(project)
      return next === project
        ? project
        : syncNestedLayers(addStills(next, stills))
    })
  const changed = change(useEditor.getState().history.present)
  if (missingShots(changed).length === 0) {
    apply([])
    return
  }
  void busyWhile(async () => apply(await nestedStills(changed)))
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
    />
  )
}

const EDGES = ['top', 'left', 'right', 'bottom'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1 },
}))
