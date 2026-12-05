import { ActivityIndicator, StyleSheet, Text } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { createStyles, useColors } from '@/theme/use-theme'
import { Overlay } from './overlay'
import { font, radius, space } from './tokens'
import { usePresence } from './use-presence'

export function LoadingOverlay({
  open,
  label,
}: {
  open: boolean
  label: string
}) {
  const colors = useColors()
  const styles = useStyles()
  const presence = usePresence(open)
  const progress = presence.progress
  const cardStyle = useAnimatedStyle(() => ({ opacity: progress.get() }))
  if (!presence.mounted) return null
  return (
    <Overlay
      open={open}
      progress={progress}
      scrim='dialog'
      onRequestClose={ignoreClose}
    >
      <Animated.View
        accessible
        accessibilityRole='progressbar'
        accessibilityLabel={label}
        accessibilityLiveRegion='polite'
        style={[styles.card, cardStyle]}
      >
        <ActivityIndicator size='large' color={colors.primary} />
        <Text style={styles.label}>{label}</Text>
      </Animated.View>
    </Overlay>
  )
}

const ignoreClose = () => undefined

const useStyles = createStyles((colors) => ({
  card: {
    alignSelf: 'center',
    marginVertical: 'auto',
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.popover,
    boxShadow: `0 12px 32px ${colors.shadow}`,
  },
  label: { ...font.button, color: colors.foreground },
}))
