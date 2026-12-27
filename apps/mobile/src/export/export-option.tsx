import type { ExportFormat } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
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

export function ChoiceToggle<T extends string | number>({
  label,
  value,
  options,
  textOf,
  onChange,
}: {
  label: string
  value: T
  options: readonly T[]
  textOf: (value: T) => string
  onChange: (value: T) => void
}) {
  return (
    <ToggleGroup
      type='single'
      value={String(value)}
      accessibilityLabel={label}
      onValueChange={(next) => {
        const chosen = options.find((option) => String(option) === next)
        if (chosen !== undefined) onChange(chosen)
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option}
          value={String(option)}
          accessibilityLabel={textOf(option)}
        >
          <ToggleGroupItemText>{textOf(option)}</ToggleGroupItemText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function SwitchOption({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Label>{label}</Label>
        <Text style={styles.switchHint}>{hint}</Text>
      </View>
      <Switch
        checked={checked}
        disabled={disabled}
        accessibilityLabel={label}
        onCheckedChange={onChange}
      />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  text: { flex: 1, gap: 2 },
  switchHint: { color: colors.mutedForeground, fontSize: 13 },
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
