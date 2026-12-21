import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { fontFamily } from '@/theme/fonts'
import { createStyles } from '@/theme/use-theme'

export function EmptyState({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <View style={styles.container}>
      <Text
        accessibilityRole='header'
        accessibilityLabel={strings.projects.emptyTitle}
        style={styles.title}
      >
        {strings.projects.emptyTitle}
      </Text>
      <Text style={styles.body}>{strings.projects.emptyBody}</Text>
      <View style={styles.actions}>{children}</View>
    </View>
  )
}

const MAX_WIDTH = 480

const useStyles = createStyles((colors) => ({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  title: {
    color: colors.foreground,
    fontFamily: fontFamily.display,
    fontSize: 44,
    lineHeight: 50,
    textTransform: 'uppercase',
  },
  body: {
    color: colors.mutedForeground,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: Spacing.lg,
  },
  actions: { gap: Spacing.md },
}))
