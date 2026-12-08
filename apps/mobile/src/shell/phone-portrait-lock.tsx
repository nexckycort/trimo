import * as ScreenOrientation from 'expo-screen-orientation'
import { useEffect } from 'react'
import { useWindowDimensions } from 'react-native'
import { usePreviewFullscreen } from '@/editor/fullscreen/fullscreen-store'
import { isTablet } from './layout'

export function PhonePortraitLock() {
  const tablet = isTablet(useWindowDimensions())
  const fullscreen = usePreviewFullscreen()
  const rotates = tablet || fullscreen
  useEffect(() => {
    void (rotates
      ? ScreenOrientation.unlockAsync()
      : ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.PORTRAIT_UP
        ))
  }, [rotates])
  return null
}
