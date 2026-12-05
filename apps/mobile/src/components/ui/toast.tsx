import { useEffect } from 'react'
import { Text } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { createStyles } from '@/theme/use-theme'
import { useToast } from './toast-store'
import { font, motion, radius, space } from './tokens'

const TOAST_MS = 2500

export function Toaster() {
  const styles = useStyles()
  const current = useToast((state) => state.current)

  useEffect(() => {
    if (!current) return undefined
    const timer = setTimeout(
      () => useToast.setState({ current: null }),
      TOAST_MS
    )
    return () => clearTimeout(timer)
  }, [current])

  if (!current) return null
  return (
    <Animated.View
      entering={FadeIn.duration(motion.enterMs)}
      exiting={FadeOut.duration(motion.exitMs)}
      pointerEvents='none'
      style={styles.toast}
    >
      <Text
        testID='toast'
        numberOfLines={2}
        maxFontSizeMultiplier={1.5}
        style={styles.text}
      >
        {current.message}
      </Text>
    </Animated.View>
  )
}

const useStyles = createStyles((colors) => ({
  toast: {
    position: 'absolute',
    top: 64,
    alignSelf: 'center',
    maxWidth: '80%',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    borderCurve: 'continuous',
    backgroundColor: colors.foreground,
  },
  text: { ...font.label, color: colors.background, textAlign: 'center' },
}))
