import { type RefObject, useEffect } from 'react'
import { type HostInstance, Keyboard, Platform, TextInput } from 'react-native'
import { useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { motion } from './tokens'

const IOS = Platform.OS === 'ios'

export const useKeyboardLift = (container: RefObject<HostInstance | null>) => {
  const lift = useSharedValue(0)
  const insets = useSafeAreaInsets()
  const uncountedNavigationBar = IOS ? 0 : insets.bottom

  useEffect(() => {
    const animate = (height: number) =>
      lift.set(withTiming(height, { duration: motion.enterMs }))
    const show = Keyboard.addListener(
      IOS ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => {
        const focused = TextInput.State.currentlyFocusedInput()
        if (focused && container.current?.contains(focused))
          animate(event.endCoordinates.height + uncountedNavigationBar)
      }
    )
    const hide = Keyboard.addListener(
      IOS ? 'keyboardWillHide' : 'keyboardDidHide',
      () => animate(0)
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [uncountedNavigationBar, container, lift])

  return lift
}
