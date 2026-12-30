import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { useEditor } from '../editor-store'
import { useToolStore } from '../tools/tool-store'
import type { EditorView } from './session'
import { saveSession, saveViewSoon } from './session-writer'

export const useSession = (view: EditorView) => {
  const playheadUs = useSharedValue(view.playheadUs)
  const pxPerSecond = useSharedValue(view.pxPerSecond)
  const playing = useSharedValue(false)

  useEffect(() => {
    const timeline = { playheadUs, pxPerSecond, playing }
    const changed = () =>
      AppState.currentState === 'active'
        ? saveViewSoon(timeline)
        : void saveSession(timeline)
    const unsubscribeEditor = useEditor.subscribe(changed)
    const unsubscribeTools = useToolStore.subscribe((tools, previous) => {
      if (tools.menu !== previous.menu || tools.panelId !== previous.panelId)
        changed()
    })
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void saveSession(timeline)
    })
    return () => {
      unsubscribeEditor()
      unsubscribeTools()
      appState.remove()
      void saveSession(timeline)
    }
  }, [playheadUs, pxPerSecond, playing])

  return {
    playheadUs,
    pxPerSecond,
    playing,
    saveSoon: () => saveViewSoon({ playheadUs, pxPerSecond, playing }),
  }
}
