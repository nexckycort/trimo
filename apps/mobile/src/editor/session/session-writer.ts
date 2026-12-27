import { encodeHistory } from '@trimo/core/undo-history'
import { AppState } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { createLatestWriter } from '@/lib/latest-writer'
import { writeHistory } from '@/lib/project-storage'
import { writeSession } from '@/lib/session-storage'
import { currentSelection, useEditor } from '../editor-store'
import { useToolStore } from '../tools/tool-store'
import { encodeSession } from './session'

const SAVE_DELAY_MS = 400

export type SessionTimeline = {
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  playing: SharedValue<boolean>
}

const view = createLatestWriter(
  (timeline: SessionTimeline & { immediate?: boolean }) => {
    if (
      !timeline.immediate &&
      timeline.playing.get() &&
      AppState.currentState === 'active'
    )
      return Promise.resolve()
    const editor = useEditor.getState()
    const tools = useToolStore.getState()
    return writeSession(
      editor.history.present.id,
      encodeSession({
        playheadUs: Math.round(timeline.playheadUs.get()),
        pxPerSecond: timeline.pxPerSecond.get(),
        selection: currentSelection(editor),
        menu: tools.menu,
        panelId: tools.panelId,
      })
    )
  },
  (run) => setTimeout(run, SAVE_DELAY_MS)
)

const steps = createLatestWriter(
  (saved: { id: string; history: string }) =>
    writeHistory(saved.id, saved.history),
  () => {}
)

const written = { history: useEditor.getState().history }

export const saveViewSoon = (timeline: SessionTimeline) =>
  view.schedule(timeline)

export const saveSession = (timeline: SessionTimeline) => {
  view.schedule({ ...timeline, immediate: true })
  const editor = useEditor.getState()
  if (editor.history !== written.history) {
    written.history = editor.history
    steps.schedule({
      id: editor.history.present.id,
      history: encodeHistory(editor),
    })
  }
  return sessionSaved()
}

export const sessionSaved = () => Promise.all([view.flush(), steps.flush()])
