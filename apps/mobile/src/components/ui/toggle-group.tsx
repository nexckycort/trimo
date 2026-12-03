import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { createContext, type ReactNode, use } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { color, font, MIN_TOUCH, radius, space } from './tokens'

type ToggleGroupContextValue = {
  value: string
  onValueChange: (value: string) => void
  disabled: boolean
}

const ToggleGroupContext = createContext<ToggleGroupContextValue | null>(null)

const ToggleGroupItemContext = createContext({ selected: false })

export function ToggleGroup({
  value,
  disabled = false,
  accessibilityLabel,
  onValueChange,
  children,
}: {
  type: 'single'
  value: string
  disabled?: boolean
  accessibilityLabel: string
  onValueChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <ToggleGroupContext value={{ value, onValueChange, disabled }}>
      <View
        accessibilityRole='radiogroup'
        accessibilityLabel={accessibilityLabel}
        style={styles.group}
      >
        {children}
      </View>
    </ToggleGroupContext>
  )
}

function useToggleGroup() {
  const group = use(ToggleGroupContext)
  if (!group)
    throw new Error('ToggleGroup parts must be rendered inside ToggleGroup')
  return group
}

export function ToggleGroupItem({
  value,
  accessibilityLabel,
  children,
}: {
  value: string
  accessibilityLabel: string
  children: ReactNode
}) {
  const group = useToggleGroup()
  const { onValueChange, disabled } = group
  const selected = group.value === value
  return (
    <Pressable
      accessibilityRole='radio'
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      android_ripple={RIPPLE}
      onPress={() => {
        if (selected) return
        void Haptics.selectionAsync()
        onValueChange(value)
      }}
      style={({ pressed }) => [
        styles.item,
        selected ? styles.selected : null,
        pressed && Platform.OS === 'ios' && !selected ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <ToggleGroupItemContext value={{ selected }}>
        {children}
      </ToggleGroupItemContext>
    </Pressable>
  )
}

export function ToggleGroupItemText({ children }: { children: ReactNode }) {
  const { selected } = use(ToggleGroupItemContext)
  return (
    <Text
      numberOfLines={1}
      style={[styles.text, selected ? styles.selectedText : null]}
    >
      {children}
    </Text>
  )
}

export function ToggleGroupItemIcon({
  name,
}: {
  name: SymbolViewProps['name']
}) {
  const { selected } = use(ToggleGroupItemContext)
  return (
    <SymbolView
      name={name}
      size={18}
      weight='semibold'
      tintColor={selected ? color.primaryForeground : color.foreground}
    />
  )
}

const RIPPLE = { color: color.ripple }

const styles = StyleSheet.create({
  group: { flexDirection: 'row', gap: space.xs },
  item: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  selected: { backgroundColor: color.primary },
  pressed: { backgroundColor: color.pressed },
  disabled: { opacity: 0.4 },
  text: { ...font.label, fontSize: 14, color: color.foreground },
  selectedText: { color: color.primaryForeground },
})
