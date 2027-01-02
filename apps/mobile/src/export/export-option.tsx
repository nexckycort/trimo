import type { ExportFormat } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { createStyles } from '@/theme/use-theme'
import { useExportSettings } from './export-settings'

type HeadingProps = {
  label: string
  hint?: string
  value?: string
  tone?: 'muted' | 'warning'
}

export function OptionHeading({
  label,
  hint,
  value,
  tone = 'muted',
}: HeadingProps) {
  const styles = useStyles()
  return (
    <View style={styles.heading}>
      <View style={styles.title}>
        <Text style={styles.label}>{label}</Text>
        {value ? <Text style={styles.value}>{value}</Text> : null}
      </View>
      {hint ? (
        <Text
          style={[styles.hint, tone === 'warning' ? styles.warning : null]}
          accessibilityRole={tone === 'warning' ? 'alert' : undefined}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

export function Option({
  children,
  ...heading
}: HeadingProps & { children: ReactNode }) {
  const styles = useStyles()
  return (
    <View style={styles.option}>
      <OptionHeading {...heading} />
      {children}
    </View>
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
      variant='outline'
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

const useStyles = createStyles((colors) => ({
  option: { gap: Spacing.sm },
  heading: { gap: 2 },
  title: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  label: {
    flexShrink: 1,
    color: colors.foreground,
    fontSize: 17,
    fontWeight: '700',
  },
  value: {
    color: colors.foreground,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: { color: colors.mutedForeground, fontSize: 14 },
  warning: { color: colors.destructive },
}))
