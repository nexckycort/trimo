import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function NewProjectButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={RIPPLE}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
    >
      <SymbolView
        name={{ ios: 'plus', android: 'add', web: 'add' }}
        size={20}
        weight='semibold'
        tintColor={Colors.onPrimary}
      />
      <Text style={styles.label}>{strings.projects.newProject}</Text>
    </Pressable>
  )
}

const RIPPLE = { color: 'rgba(255, 255, 255, 0.25)' }

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: Colors.primary,
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.4)',
  },
  pressed: { opacity: 0.85 },
  label: { color: Colors.onPrimary, fontSize: 16, fontWeight: '600' },
})
