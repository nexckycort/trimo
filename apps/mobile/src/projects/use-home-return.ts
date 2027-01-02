import { useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { AppState } from 'react-native'

export const useHomeReturn = (
  onReturn: ((now: number) => Promise<unknown>) | null
) =>
  useFocusEffect(
    useCallback(() => {
      if (!onReturn) return undefined
      void onReturn(Date.now())
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void onReturn(Date.now())
      })
      return () => subscription.remove()
    }, [onReturn])
  )
