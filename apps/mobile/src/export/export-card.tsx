import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { radius } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { OptionHeading } from './export-option'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function ExportCard({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return <View style={[styles.card, styles.body]}>{children}</View>
}

export function AdvancedCard({
  open,
  onOpenChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  const styles = useStyles()
  const colors = useColors()
  const { meta } = useExportSettings()
  const warning = !open && meta.invalidSize
  return (
    <View style={[styles.card, styles.advanced]}>
      <Pressable
        testID='export-advanced'
        accessibilityRole='button'
        accessibilityLabel={copy.advanced}
        accessibilityState={{ expanded: open }}
        android_ripple={{ color: colors.ripple }}
        onPress={() => onOpenChange(!open)}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <OptionHeading
            label={copy.advanced}
            hint={
              open ? '' : warning ? copy.sizeLimitInvalid : copy.advancedHint
            }
            tone={warning ? 'warning' : 'muted'}
          />
        </View>
        <SymbolView
          name={open ? COLLAPSE : EXPAND}
          size={22}
          tintColor={colors.foreground}
        />
      </Pressable>
      {open ? <View style={styles.advancedBody}>{children}</View> : null}
    </View>
  )
}

export function CardDivider() {
  const styles = useStyles()
  return <View importantForAccessibility='no' style={styles.divider} />
}

const EXPAND = {
  ios: 'chevron.down',
  android: 'keyboard_arrow_down',
  web: 'keyboard_arrow_down',
} as const

const COLLAPSE = {
  ios: 'chevron.up',
  android: 'keyboard_arrow_up',
  web: 'keyboard_arrow_up',
} as const

const useStyles = createStyles((colors) => ({
  card: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.card,
  },
  body: { padding: Spacing.lg, gap: Spacing.xl },
  advanced: { backgroundColor: colors.muted },
  advancedBody: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  headerText: { flex: 1 },
  divider: {
    height: 1,
    backgroundColor: colors.mutedForeground,
    opacity: 0.3,
  },
}))
