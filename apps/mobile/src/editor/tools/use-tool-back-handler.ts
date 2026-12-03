import { useEffect } from 'react'
import { BackHandler } from 'react-native'
import { currentSelection, useEditor } from '../editor-store'
import { resetToolUi, useToolStore } from './tool-store'

export const useToolBackHandler = () => {
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        const tools = useToolStore.getState()
        const editor = useEditor.getState()
        if (tools.panelId) {
          tools.closePanel()
          return true
        }
        if (currentSelection(editor)) {
          editor.setSelection(null)
          return true
        }
        if (tools.menu) {
          tools.closeMenu()
          return true
        }
        return false
      }
    )
    return () => {
      subscription.remove()
      resetToolUi()
    }
  }, [])
}
