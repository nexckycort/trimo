import { SymbolView } from 'expo-symbols'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function EmptyState({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <View style={styles.container}>
      <View style={styles.icon}>
        <SymbolView
          name={{ ios: 'film.stack', android: 'video_library', web: 'movie' }}
          size={40}
          tintColor={colors.primary}
        />
      </View>
      <Text style={styles.title}>{strings.projects.emptyTitle}</Text>
      <Text style={styles.body}>{strings.projects.emptyBody}</Text>
      <View style={styles.actions}>{children}</View>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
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
    backgroundColor: colors.card,
    marginBottom: Spacing.sm,
  },
  title: { color: colors.foreground, fontSize: 22, fontWeight: '700' },
  body: {
    color: colors.mutedForeground,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  actions: { alignItems: 'center', gap: Spacing.md },
}))
