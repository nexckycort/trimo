import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { BrandColorForm } from './brand-color-form'
import { BrandColorList } from './brand-color-list'
import { BrandFonts } from './brand-fonts'

export function BrandScreen() {
  const router = useRouter()
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.common.back}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <SymbolView
            name={{
              ios: 'chevron.left',
              android: 'arrow_back',
              web: 'arrow_back',
            }}
            size={22}
            tintColor={Colors.text}
          />
        </Pressable>
        <Text style={styles.title} accessibilityRole='header'>
          {strings.brand.title}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='on-drag'
        automaticallyAdjustKeyboardInsets
      >
        <Section title={strings.brand.colors}>
          <BrandColorList />
          <BrandColorForm />
        </Section>
        <Section title={strings.brand.fonts} hint={strings.brand.fontsHint}>
          <BrandFonts />
        </Section>
      </ScrollView>
    </SafeAreaView>
  )
}

function Section({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole='header'>
        {title}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: { color: Colors.text, fontSize: 22, fontWeight: '700' },
  content: {
    gap: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  section: { gap: Spacing.md },
  sectionTitle: { color: Colors.text, fontSize: 17, fontWeight: '600' },
  hint: { color: Colors.textSecondary, fontSize: 13, marginTop: -Spacing.sm },
})
