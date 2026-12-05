import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function BrandHeader({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  const theme = useColors()
  const styles = useStyles()
  const router = useRouter()
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={strings.common.back}
        onPress={() => router.back()}
        hitSlop={12}
      >
        <SymbolView name={BACK_ICON} size={22} tintColor={theme.foreground} />
      </Pressable>
      <Text style={styles.title} accessibilityRole='header' numberOfLines={1}>
        {title}
      </Text>
      {children}
    </View>
  )
}

const BACK_ICON = {
  ios: 'chevron.left',
  android: 'arrow_back',
  web: 'arrow_back',
} as const

const useStyles = createStyles((theme) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  title: { flex: 1, color: theme.foreground, fontSize: 22, fontWeight: '700' },
}))
