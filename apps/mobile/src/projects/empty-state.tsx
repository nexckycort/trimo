import { SymbolView } from 'expo-symbols'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <View style={styles.container}>
      <View style={styles.icon}>
        <SymbolView
          name={{ ios: 'film.stack', android: 'video_library', web: 'movie' }}
          size={40}
          tintColor={Colors.primary}
        />
      </View>
      <Text style={styles.title}>{strings.projects.emptyTitle}</Text>
      <Text style={styles.body}>{strings.projects.emptyBody}</Text>
      <View style={styles.actions}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.xl,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    marginBottom: Spacing.sm,
  },
  title: { color: Colors.text, fontSize: 22, fontWeight: '700' },
  body: {
    color: Colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  actions: { alignItems: 'center', gap: Spacing.md },
})
