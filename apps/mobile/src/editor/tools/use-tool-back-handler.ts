import { useNavigation } from 'expo-router'
import { useEffect } from 'react'
import { BackHandler } from 'react-native'
import { stopEditing } from '@/lib/session-storage'
import { currentSelection, useEditor } from '../editor-store'
import { useToolStore } from './tool-store'

export const useToolBackHandler = () => {
  const navigation = useNavigation()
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
        if (navigation.isFocused()) stopEditing()
        return false
      }
    )
    return () => subscription.remove()
  }, [navigation])
}
