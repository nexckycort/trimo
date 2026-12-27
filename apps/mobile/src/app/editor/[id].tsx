import { insertClips, projectDurationUs } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { EditorScreen } from '@/editor/editor-screen'
import { useEditor } from '@/editor/editor-store'
import {
  type EditorView,
  FRESH_VIEW,
  restoreSession,
} from '@/editor/session/session'
import { sessionSaved } from '@/editor/session/session-writer'
import { decodeHistory } from '@/editor/session/undo-history'
import { TOOLS } from '@/editor/tools/registry'
import { useToolStore } from '@/editor/tools/tool-store'
import { strings } from '@/i18n/strings'
import { takeFreshProject } from '@/lib/busy'
import { loadProject, readHistory } from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import { readSession, startEditing, stopEditing } from '@/lib/session-storage'
import { takeInsertion } from '@/shared-media/pending-insertion'
import { createStyles, useColors } from '@/theme/use-theme'

export default function EditorRoute() {
  const styles = useStyles()
  const colors = useColors()
  const params = useLocalSearchParams<{ id: string }>()
  const [opened, setOpened] = useState<
    | { status: 'Loading' | 'Missing' | 'Corrupt' | 'FromNewerVersion' }
    | { status: 'Ok'; view: EditorView }
  >({ status: 'Loading' })

  useEffect(() => {
    void Promise.all([flushSave(), sessionSaved()])
      .then(() =>
        Promise.all([
          takeFreshProject(params.id) ?? loadProject(params.id),
          readSession(params.id),
          readHistory(params.id),
        ])
      )
      .then(([result, session, history]) => {
        if (result._tag !== 'Ok') return setOpened({ status: result._tag })
        const added = takeInsertion(params.id)
        const restored = restoreSession(session, result.project, TOOLS)
        const endUs = projectDurationUs(result.project)
        const view =
          added.length === 0
            ? restored
            : {
                ...FRESH_VIEW,
                pxPerSecond: restored.pxPerSecond,
                playheadUs: endUs,
              }
        const editor = useEditor.getState()
        editor.open(result.project, decodeHistory(history, result.project))
        editor.edit((project) =>
          insertClips(
            project,
            added.map((asset) => ({ clipId: randomUUID(), asset })),
            endUs
          )
        )
        editor.setSelection(view.selection)
        useToolStore.setState({ menu: view.menu, panelId: view.panelId })
        startEditing(params.id)
        setOpened({ status: 'Ok', view })
      })
  }, [params.id])

  useEffect(() => stopEditing, [])

  if (opened.status === 'Ok') return <EditorScreen view={opened.view} />
  return (
    <View style={styles.center}>
      {opened.status === 'Loading' ? (
        <ActivityIndicator color={colors.foreground} />
      ) : (
        <Text style={styles.message}>{MESSAGES[opened.status]}</Text>
      )}
    </View>
  )
}

const MESSAGES = {
  Missing: strings.editor.missing,
  Corrupt: strings.editor.corrupt,
  FromNewerVersion: strings.editor.fromNewerVersion,
}

const useStyles = createStyles((colors) => ({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  message: { color: colors.mutedForeground },
}))
