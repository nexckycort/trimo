import type { Template } from '@trimo/core'
import { decodeHistory } from '@trimo/core/undo-history'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { OpenStatus } from '@/components/open-status'
import { useEditor } from '@/editor/editor-store'
import { sessionSaved } from '@/editor/session/session-writer'
import { useToolStore } from '@/editor/tools/tool-store'
import { takeFreshProject } from '@/lib/busy'
import { reportError } from '@/lib/nexo'
import { loadProject, readHistory } from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import { startEditing, stopEditing } from '@/lib/session-storage'
import { loadTemplate, templateIdOf } from '@/lib/template-storage'
import { TemplateEditorScreen } from '@/templates/template-editor-screen'

export default function TemplateEditorRoute() {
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
        useToolStore.setState({
          menu: null,
          panelId: null,
          crop: useToolStore.getInitialState().crop,
          voiceOverOpen: false,
        })
        startEditing(params.id)
        setOpened({ status: 'Ok', template })
      })
      .catch((error: unknown) => {
        reportError(error, { area: 'project-load' })
        if (active) setOpened({ status: 'Corrupt' })
      })
    return () => {
      active = false
    }
  }, [params.id])

  useEffect(() => stopEditing, [])

  if (opened.status === 'Ok')
    return <TemplateEditorScreen template={opened.template} />
  return <OpenStatus status={opened.status} />
}

const readSourceTemplate = async (projectId: string) => {
  const id = await templateIdOf(projectId)
  if (!id) return null
  const result = await loadTemplate(id)
  return result._tag === 'Ok' ? result.template : null
}
