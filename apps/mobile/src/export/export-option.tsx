import type { ExportFormat } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { createStyles } from '@/theme/use-theme'
import { useExportSettings } from './export-settings'

export function Option({
  label,
  hint,
  tone = 'muted',
  children,
}: {
  label: string
  hint: string
  tone?: 'muted' | 'warning'
  children: ReactNode
}) {
  const styles = useStyles()
  return (
    <View>
      <View style={styles.heading}>
        <Label>{label}</Label>
        <Text
          style={[styles.hint, tone === 'warning' ? styles.warning : null]}
          numberOfLines={3}
          accessibilityRole={tone === 'warning' ? 'alert' : undefined}
        >
          {hint}
        </Text>
      </View>
      {children}
    </View>
  )
}

export function ChoiceRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
    >
      {children}
    </ScrollView>
  )
}

export function ForKind({
  kinds,
  children,
}: {
  kinds: readonly ExportFormat[]
  children: ReactNode
}) {
  const { state } = useExportSettings()
  if (!kinds.includes(state.kind)) return null
  return <>{children}</>
}

const useStyles = createStyles((colors) => ({
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  hint: {
    flex: 1,
    textAlign: 'right',
    color: colors.mutedForeground,
    fontSize: 13,
  },
  warning: { color: colors.destructive },
}))
