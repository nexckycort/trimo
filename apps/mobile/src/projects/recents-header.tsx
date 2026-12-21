import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { Pressable, Text, View } from 'react-native'
import { MIN_TOUCH } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function RecentsHeader({ onSeeAll }: { onSeeAll: () => void }) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <View style={styles.header}>
      <Text accessibilityRole='header' style={styles.title}>
        {strings.projects.recents}
      </Text>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={strings.projects.seeAll}
        android_ripple={{ color: colors.ripple, borderless: true }}
        onPress={onSeeAll}
        style={({ pressed }) => [
          styles.seeAll,
          pressed ? styles.pressed : null,
        ]}
      >
        <Text style={styles.seeAllText}>{strings.projects.seeAll}</Text>
        <SymbolView
          name={{
            ios: 'chevron.right',
            android: 'chevron_right',
            web: 'chevron_right',
          }}
          size={16}
          tintColor={colors.foreground}
        />
      </Pressable>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700' },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: MIN_TOUCH,
    paddingLeft: Spacing.md,
  },
  pressed: { opacity: 0.6 },
  seeAllText: { color: colors.foreground, fontSize: 15, fontWeight: '500' },
}))
