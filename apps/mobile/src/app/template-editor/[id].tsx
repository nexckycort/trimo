import type { Template } from '@trimo/core'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { useEditor } from '@/editor/editor-store'
import { sessionSaved } from '@/editor/session/session-writer'
import { decodeHistory } from '@/editor/session/undo-history'
import { useToolStore } from '@/editor/tools/tool-store'
import { strings } from '@/i18n/strings'
import { takeFreshProject } from '@/lib/busy'
import { loadProject, readHistory } from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import { startEditing, stopEditing } from '@/lib/session-storage'
import { loadTemplate, templateIdOf } from '@/lib/template-storage'
import { TemplateEditorScreen } from '@/templates/template-editor-screen'
import { createStyles, useColors } from '@/theme/use-theme'

export default function TemplateEditorRoute() {
  const styles = useStyles()
  const colors = useColors()
  const params = useLocalSearchParams<{ id: string }>()
  const [opened, setOpened] = useState<
    | { status: 'Loading' | 'Missing' | 'Corrupt' | 'FromNewerVersion' }
    | { status: 'Ok'; template: Template | null }
  >({ status: 'Loading' })

  useEffect(() => {
    let active = true
    void Promise.all([flushSave(), sessionSaved()])
      .then(() => {
        const fresh = takeFreshProject(params.id)
        return Promise.all([
          fresh ?? loadProject(params.id),
          fresh ? null : readHistory(params.id).catch(() => null),
          fresh?.template ?? readSourceTemplate(params.id),
        ])
      })
      .then(([result, history, template]) => {
        if (!active) return
        if (result._tag !== 'Ok') return setOpened({ status: result._tag })
        const editor = useEditor.getState()
        editor.open(result.project, decodeHistory(history, result.project))
        useToolStore.setState({ menu: null, panelId: null })
        startEditing(params.id)
        setOpened({ status: 'Ok', template })
      })
    return () => {
      active = false
    }
  }, [params.id])

  useEffect(() => stopEditing, [])

  if (opened.status === 'Ok')
    return <TemplateEditorScreen template={opened.template} />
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

const readSourceTemplate = async (projectId: string) => {
  const id = await templateIdOf(projectId)
  if (!id) return null
  const result = await loadTemplate(id)
  return result._tag === 'Ok' ? result.template : null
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
