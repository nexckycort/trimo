import * as ScreenOrientation from 'expo-screen-orientation'
import { useEffect } from 'react'
import { useWindowDimensions } from 'react-native'
import { isTablet } from './layout'

export function PhonePortraitLock() {
  const tablet = isTablet(useWindowDimensions())
  useEffect(() => {
    void (tablet
      ? ScreenOrientation.unlockAsync()
      : ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.PORTRAIT_UP
        ))
  }, [tablet])
  return null
}
