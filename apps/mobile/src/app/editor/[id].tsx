import { insertClips, projectDurationUs } from '@trimo/core'
import { decodeHistory, recoverPreviousProject } from '@trimo/core/undo-history'
import { randomUUID } from 'expo-crypto'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { OpenStatus } from '@/components/open-status'
import { EditorScreen } from '@/editor/editor-screen'
import { useEditor } from '@/editor/editor-store'
import {
  type EditorView,
  FRESH_VIEW,
  restoreSession,
} from '@/editor/session/session'
import { sessionSaved } from '@/editor/session/session-writer'
import { TOOLS } from '@/editor/tools/registry'
import { useToolStore } from '@/editor/tools/tool-store'
import { takeFreshProject } from '@/lib/busy'
import { reportError } from '@/lib/nexo'
import { loadProject, readHistory, recoveryCopy } from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import { readSession, startEditing, stopEditing } from '@/lib/session-storage'
import { RecoverCopy } from '@/projects/recover-copy'
import { takeInsertion } from '@/shared-media/pending-insertion'

export default function EditorRoute() {
  const params = useLocalSearchParams<{ id: string }>()
  const [opened, setOpened] = useState<
    | { status: 'Loading' | 'Missing' | 'Corrupt' | 'FromNewerVersion' }
    | { status: 'Ok'; view: EditorView }
    | {
        status: 'Recoverable'
        previous: NonNullable<ReturnType<typeof recoverPreviousProject>>
      }
  >({ status: 'Loading' })

  useEffect(() => {
    let active = true
    void Promise.all([flushSave(), sessionSaved()])
      .then(() =>
        Promise.all([
          takeFreshProject(params.id) ?? loadProject(params.id),
          readSession(params.id).catch(() => null),
          readHistory(params.id).catch(() => null),
        ])
      )
      .then(async ([result, session, history]) => {
        if (!active) return
        if (result._tag === 'Corrupt') {
          const previous = await recoveryCopy(
            params.id,
            recoverPreviousProject(history, params.id)
          )
          if (!active) return
          if (previous) return setOpened({ status: 'Recoverable', previous })
        }
        if (result._tag !== 'Ok') return setOpened({ status: result._tag })
        const added = takeInsertion(params.id)
        const restored = restoreSession(session, result.project, TOOLS)
        const view =
          added.length === 0
            ? restored
            : {
                ...FRESH_VIEW,
                pxPerSecond: restored.pxPerSecond,
                playheadUs: projectDurationUs(result.project),
              }
        const editor = useEditor.getState()
        editor.open(result.project, decodeHistory(history, result.project))
        if (added.length > 0)
          editor.edit((project) =>
            insertClips(
              project,
              added.map((asset) => ({ clipId: randomUUID(), asset })),
              view.playheadUs
            )
          )
        if (view.selection) editor.setSelection(view.selection)
        useToolStore.setState({
          menu: view.menu,
          panelId: view.panelId,
          crop: useToolStore.getInitialState().crop,
          voiceOverOpen: false,
        })
        startEditing(params.id)
        setOpened({ status: 'Ok', view })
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

  if (opened.status === 'Ok') return <EditorScreen view={opened.view} />
  if (opened.status === 'Recoverable')
    return (
      <OpenStatus status='Corrupt'>
        <RecoverCopy previous={opened.previous} />
      </OpenStatus>
    )
  return <OpenStatus status={opened.status} />
}
