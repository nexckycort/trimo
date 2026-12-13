import { Spacing } from '@trimo/theme'
import { Text } from 'react-native'
import { font } from '@/components/ui/tokens'
import { createStyles } from '@/theme/use-theme'

export const usePanelStyles = createStyles(() => ({
  body: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
}))

export function PanelMessage({ children }: { children: string }) {
  const styles = useStyles()
  return (
    <Text
      style={styles.message}
      maxFontSizeMultiplier={1.5}
      accessibilityLiveRegion='polite'
    >
      {children}
    </Text>
  )
}

const useStyles = createStyles((colors) => ({
  message: { ...font.label, color: colors.mutedForeground },
}))
