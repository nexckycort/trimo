import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function NewProjectButton({ onPress }: { onPress: () => void }) {
  return (
    <HomeAction
      symbol={{ ios: 'plus', android: 'add', web: 'add' }}
      label={strings.projects.newProject}
      color={Colors.onPrimary}
      style={styles.primary}
      onPress={onPress}
    />
  )
}

export function RecordVideoButton({ onPress }: { onPress: () => void }) {
  return (
    <HomeAction
      symbol={{ ios: 'video.fill', android: 'videocam', web: 'videocam' }}
      label={strings.recorder.record}
      color={Colors.text}
      style={styles.secondary}
      onPress={onPress}
    />
  )
}

function HomeAction({
  symbol,
  label,
  color,
  style,
  onPress,
}: {
  symbol: SymbolViewProps['name']
  label: string
  color: string
  style: ViewStyle
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={RIPPLE}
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

const RIPPLE = { color: 'rgba(255, 255, 255, 0.25)' }

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.4)',
  },
  primary: { backgroundColor: Colors.primary },
  secondary: { backgroundColor: Colors.surfaceRaised },
  pressed: { opacity: 0.85 },
  label: { fontSize: 17, fontWeight: '700' },
})
