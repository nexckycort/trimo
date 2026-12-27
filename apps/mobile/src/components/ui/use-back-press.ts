import { useEffect } from 'react'
import { BackHandler } from 'react-native'

export function useBackPress(onBack: () => void) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onBack()
        return true
      }
    )
    return () => subscription.remove()
  }, [onBack])
}
