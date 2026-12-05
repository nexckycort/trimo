import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Pressable, Text, type ViewStyle } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function NewProjectButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <HomeAction
      symbol={{ ios: 'plus', android: 'add', web: 'add' }}
      label={strings.projects.newProject}
      color={colors.primaryForeground}
      ripple={colors.rippleOnPrimary}
      style={styles.primary}
      onPress={onPress}
    />
  )
}

export function RecordVideoButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <HomeAction
      symbol={{ ios: 'video.fill', android: 'videocam', web: 'videocam' }}
      label={strings.recorder.record}
      color={colors.foreground}
      ripple={colors.ripple}
      style={styles.secondary}
      onPress={onPress}
    />
  )
}

function HomeAction({
  symbol,
  label,
  color,
  ripple,
  style,
  onPress,
}: {
  symbol: SymbolViewProps['name']
  label: string
  color: string
  ripple: string
  style: ViewStyle
  onPress: () => void
}) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: ripple }}
      style={({ pressed }) => [
        styles.button,
        style,
        pressed ? styles.pressed : null,
      ]}
    >
      <SymbolView name={symbol} size={20} weight='semibold' tintColor={color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  )
}

const useStyles = createStyles((colors) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: `0 6px 16px ${colors.thumbShadow}`,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.muted },
  pressed: { opacity: 0.85 },
  label: { fontSize: 17, fontWeight: '700' },
}))
