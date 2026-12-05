import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function BrandHeader({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  const router = useRouter()
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={strings.common.back}
        onPress={() => router.back()}
        hitSlop={12}
      >
        <SymbolView name={BACK_ICON} size={22} tintColor={Colors.text} />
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

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  title: { flex: 1, color: Colors.text, fontSize: 22, fontWeight: '700' },
})
